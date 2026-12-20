import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  InternalServerErrorException,
  Optional,
} from '@nestjs/common';
import {
  PaymentProvider,
  PaymentWebhookPayload,
  WebhookProcessingResult,
  WebhookIngestionResult,
  EntitlementTier,
  TIER_ENTITLEMENT_FEATURES,
  TIER_PRICING_CENTS,
  PLATFORM_REVENUE_SPLIT,
  UserEntitlement,
  CheckoutSessionRequest,
  CheckoutSessionResponse,
  CreatorEarningsSummary,
} from '@platform/types';
import { DatabaseService } from '../database/database.service.js';
import { isPinnedFounderUser } from '../auth/founder-pin.util.js';
import { PaymentAdapterRegistry } from './adapters/payment-adapter.registry.js';
import { WebhookVerificationContext } from './adapters/payment-provider.adapter.js';
import { CreatorEligibilityService } from '../creator-eligibility/creator-eligibility.service.js';
import { CreatorLedgerService } from './creator-ledger.service.js';

@Injectable()
export class MonetizationService {
  private readonly logger = new Logger(MonetizationService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly adapterRegistry: PaymentAdapterRegistry,
    @Optional() private readonly creatorEligibilityService?: CreatorEligibilityService,
    @Optional() private readonly creatorLedgerService?: CreatorLedgerService
  ) {}

  /**
   * P1 Phase 4: Durable Webhook Inbox & Mandatory Ingestion
   * Receives and verifies webhooks, validates provider event IDs,
   * durably persists verified events in `payment_webhook_events` with status 'RECEIVED',
   * and returns HTTP 200 without executing downstream entitlement or subscription changes.
   */
  async ingestWebhook(
    provider: PaymentProvider,
    context: WebhookVerificationContext
  ): Promise<WebhookIngestionResult> {
    // 1. Raw request body validation
    if (
      !context ||
      !context.rawBody ||
      (typeof context.rawBody === 'string' && context.rawBody.trim().length === 0) ||
      (Buffer.isBuffer(context.rawBody) && context.rawBody.length === 0)
    ) {
      throw new BadRequestException('Missing raw webhook request body');
    }

    // 2. Resolve adapter
    const adapter = this.adapterRegistry.getAdapter(provider);
    if (!adapter) {
      throw new BadRequestException(`Unsupported payment provider: ${provider}`);
    }

    // 3. Verify Webhook Signature against exact raw bytes (Stateless, in-memory, no open DB transaction)
    const verification = await adapter.verifyWebhook(context);
    if (!verification.isValid) {
      this.logger.warn(
        `[Monetization Security] Webhook signature verification failed for ${provider}: ${verification.error}`
      );
      throw new BadRequestException(
        `Webhook verification failed: ${verification.error || 'Invalid signature'}`
      );
    }

    // 4. Validate Provider Event ID
    const providerEventId =
      typeof verification.providerEventId === 'string'
        ? verification.providerEventId.trim()
        : '';
    if (!providerEventId) {
      this.logger.warn(`[Monetization Ingestion] Missing provider event ID for ${provider} webhook`);
      throw new BadRequestException('Missing or malformed provider event ID');
    }

    // 5. Sanitize payload for durable storage (zero credit card or sensitive details stored)
    const sanitizedPayload = this.sanitizeWebhookPayload(verification.payload);

    // Extract signature header (case-insensitive)
    const headers = context.headers || {};
    const signatureHeader = String(
      headers['stripe-signature'] ||
        headers['Stripe-Signature'] ||
        headers['x-signature'] ||
        headers['X-Signature'] ||
        headers['x-razorpay-signature'] ||
        headers['X-Razorpay-Signature'] ||
        ''
    );

    const eventType = verification.eventType || 'unknown';
    const db = this.databaseService.getAdminClient();
    const nowIso = new Date().toISOString();

    let orderingKey: string | null = null;
    try {
      const normalizedPreview = adapter.normalizeWebhookEvent(verification.payload);
      orderingKey =
        normalizedPreview.provider_subscription_id ||
        normalizedPreview.provider_transfer_id ||
        providerEventId;
    } catch {
      orderingKey = providerEventId;
    }

    // 6. Durable Inbox Persistence: Status 'RECEIVED'
    const { data: createdEvent, error: insertError } = await db
      .from('payment_webhook_events')
      .insert({
        provider,
        provider_event_id: providerEventId,
        event_type: eventType,
        signature_header: signatureHeader || null,
        status: 'RECEIVED',
        payload: sanitizedPayload,
        retry_count: 0,
        next_retry_at: nowIso,
        ordering_key: orderingKey,
      })
      .select('id, status, created_at')
      .single();

    if (insertError) {
      // 7. Handle Duplicate Delivery safely (PostgreSQL 23505 unique constraint violation)
      if (insertError.code === '23505') {
        const { data: existingEvent, error: findError } = await db
          .from('payment_webhook_events')
          .select('id, status, event_type, retry_count, next_retry_at')
          .eq('provider', provider)
          .eq('provider_event_id', providerEventId)
          .maybeSingle();

        if (findError) {
          this.logger.error(`Database failure querying existing duplicate event: ${findError.message}`);
          throw new InternalServerErrorException('Database failure checking duplicate event');
        }

        this.logger.log(
          `[Monetization Idempotency] Duplicate webhook event detected: ${provider} [${providerEventId}] ` +
          `with existing status ${existingEvent?.status || 'UNKNOWN'}. Acknowledging without modification.`
        );

        return {
          eventId: providerEventId,
          provider,
          status: 'DUPLICATE',
          inboxId: existingEvent?.id,
          eventType: existingEvent?.event_type || eventType,
          timestamp: nowIso,
          message: 'Duplicate event already registered in inbox.',
        };
      }

      // Unrelated database failure: throw 500 so provider retries
      this.logger.error(`[Monetization Ingestion] Failed to persist webhook event in inbox: ${insertError.message}`);
      throw new InternalServerErrorException('Failed to persist webhook event in inbox');
    }

    this.logger.log(
      `[Monetization Ingestion] Webhook event successfully ingested: ${provider} [${providerEventId}] -> Inbox ID: ${createdEvent.id} (Status: RECEIVED)`
    );

    // 8. Strict Phase 5 Separation:
    // Do NOT invoke processNormalizedEvent or grant entitlements synchronously.
    return {
      eventId: providerEventId,
      provider,
      status: 'RECEIVED',
      inboxId: createdEvent.id,
      eventType,
      timestamp: createdEvent.created_at || nowIso,
      message: 'Webhook event received and durably ingested.',
    };
  }

  /**
   * Authoritative entry point for webhook ingestion across all payment providers.
   * Enforces:
   * 1. Cryptographic signature verification.
   * 2. Timestamp and replay defense.
   * 3. Idempotency logging (duplicate deliveries return 200 without duplicate execution).
   * 4. State normalization and entitlement synchronization.
   * 5. Sanitized audit logging (never stores raw card details).
   */
  async handleWebhook(
    provider: PaymentProvider,
    context: WebhookVerificationContext
  ): Promise<WebhookProcessingResult> {
    const adapter = this.adapterRegistry.getAdapter(provider);
    if (!adapter) {
      throw new BadRequestException(`Unsupported payment provider: ${provider}`);
    }

    // 1. Verify Webhook Signature and Integrity
    const verification = await adapter.verifyWebhook(context);
    if (!verification.isValid) {
      this.logger.warn(
        `[Monetization Security] Invalid webhook signature from ${provider}: ${verification.error}`
      );
      throw new BadRequestException(
        `Webhook verification failed: ${verification.error || 'Invalid signature'}`
      );
    }

    const { providerEventId, eventType, payload } = verification;
    const db = this.databaseService.getAdminClient();

    // 2. Check Idempotency Table (Replay / Duplicate Delivery Defense)
    const { data: existingEvent, error: findError } = await db
      .from('payment_webhook_events')
      .select('id, status, event_type')
      .eq('provider', provider)
      .eq('provider_event_id', providerEventId)
      .maybeSingle();

    if (findError) {
      this.logger.error(`Database error checking webhook idempotency: ${findError.message}`);
      throw new InternalServerErrorException('Database failure checking idempotency');
    }

    if (existingEvent) {
      this.logger.log(
        `[Monetization Idempotency] Duplicate webhook event detected: ${provider} [${providerEventId}] with status ${existingEvent.status}. Bypassing execution.`
      );
      return {
        eventId: providerEventId,
        provider,
        status: 'DUPLICATE',
        event: existingEvent.event_type as any,
        timestamp: new Date().toISOString(),
        message: 'Duplicate event already processed or registered.',
      };
    }

    // 3. Normalize Event
    const normalized = adapter.normalizeWebhookEvent(payload);

    // 4. Record Event in Idempotency Log (Initial Status: PROCESSING)
    const sanitizedPayload = this.sanitizeWebhookPayload(payload);
    const { data: createdEvent, error: insertError } = await db
      .from('payment_webhook_events')
      .insert({
        provider,
        provider_event_id: providerEventId,
        event_type: normalized.event,
        signature_header: String(
          context.headers['stripe-signature'] ||
            context.headers['x-signature'] ||
            context.headers['x-razorpay-signature'] ||
            ''
        ),
        status: 'PROCESSING',
        payload: sanitizedPayload,
      })
      .select('id')
      .single();

    if (insertError) {
      // In high-concurrency race conditions, if another thread inserted first, handle gracefully
      if (insertError.code === '23505') {
        return {
          eventId: providerEventId,
          provider,
          status: 'DUPLICATE',
          event: normalized.event,
          timestamp: new Date().toISOString(),
          message: 'Concurrent duplicate event handled.',
        };
      }
      this.logger.error(`Failed to record webhook event: ${insertError.message}`);
      throw new InternalServerErrorException('Failed to register webhook event');
    }

    // 5. Execute Business Logic & Entitlement Sync
    try {
      await this.processNormalizedEvent(normalized);

      // Mark Event as SUCCESS
      await db
        .from('payment_webhook_events')
        .update({
          status: 'SUCCESS',
          processed_at: new Date().toISOString(),
        })
        .eq('id', createdEvent.id);

      // Tamper-proof System Audit Trail
      await this.logMonetizationAuditEvent(
        'WEBHOOK_PROCESSED_SUCCESS',
        normalized.user_id || 'system',
        {
          provider,
          providerEventId,
          eventType: normalized.event,
          tier: normalized.tier,
          subscriptionId: normalized.provider_subscription_id,
        }
      );

      return {
        eventId: providerEventId,
        provider,
        status: 'SUCCESS',
        event: normalized.event,
        userId: normalized.user_id,
        timestamp: new Date().toISOString(),
      };
    } catch (err: any) {
      this.logger.error(
        `Failed processing normalized webhook [${providerEventId}]: ${err.message}`,
        err.stack
      );

      // Record failure in webhook log for operational diagnostics
      await db
        .from('payment_webhook_events')
        .update({
          status: 'FAILED',
          error_message: err.message,
          processed_at: new Date().toISOString(),
        })
        .eq('id', createdEvent.id);

      await this.logMonetizationAuditEvent(
        'WEBHOOK_PROCESSING_FAILED',
        normalized.user_id || 'system',
        {
          provider,
          providerEventId,
          error: err.message,
        }
      );

      throw err;
    }
  }

  /**
   * Internal / Worker processor for normalized payment and subscription events.
   * Uses deterministic transaction & ledger idempotency keys derived from inbox events.
   */
  async processNormalizedEvent(
    event: PaymentWebhookPayload,
    inboxContext?: { inboxEventId?: string; providerEventId?: string }
  ): Promise<void> {
    const db = this.databaseService.getAdminClient();
    const deterministicEventRef =
      inboxContext?.providerEventId || inboxContext?.inboxEventId || null;

    switch (event.event) {
      case 'subscription.created':
      case 'subscription.updated': {
        if (!event.provider_subscription_id) {
          this.logger.warn('Subscription event missing provider_subscription_id, skipping.');
          return;
        }

        // If user_id is missing, look up existing subscription by provider_subscription_id
        let resolvedUserId = event.user_id;
        const { data: existingSub } = await db
          .from('subscriptions')
          .select('id, user_id, status, tier, current_period_start, current_period_end, updated_at')
          .eq('provider_subscription_id', event.provider_subscription_id)
          .maybeSingle();

        if (!resolvedUserId && existingSub) {
          resolvedUserId = existingSub.user_id;
        }

        if (!resolvedUserId) {
          this.logger.warn(
            `Unable to correlate subscription [${event.provider_subscription_id}] with a platform user.`
          );
          return;
        }

        // Event Ordering & Stale Event Defense:
        // If an existing subscription is already present, verify whether this incoming event is stale.
        // Both incomingTime and existingTime are derived strictly from provider event generation timestamps
        // (event.timestamp) to ensure monotonic ordering without comparing against server wall-clock drift.
        if (existingSub && existingSub.updated_at && event.timestamp) {
          const incomingTime = new Date(event.timestamp).getTime();
          const existingTime = new Date(existingSub.updated_at).getTime();
          if (incomingTime < existingTime) {
            this.logger.warn(
              `[Monetization Ordering] Ignored stale subscription event for [${event.provider_subscription_id}]. ` +
              `Incoming provider event timestamp (${event.timestamp}) < authoritative provider timestamp (${existingSub.updated_at}).`
            );
            return;
          }
        }

        const tier = (event.tier as EntitlementTier) || 'PRO_LEARNER';
        const now = new Date().toISOString();
        const periodStart = event.current_period_start || now;
        const periodEnd =
          event.current_period_end ||
          new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

        // Upsert subscription record
        const eventTimestamp = event.timestamp || now;
        const { data: subRecord, error: subError } = await db
          .from('subscriptions')
          .upsert(
            {
              user_id: resolvedUserId,
              provider: event.provider,
              provider_customer_id: event.provider_customer_id || 'cust_unknown',
              provider_subscription_id: event.provider_subscription_id,
              status: event.status || 'ACTIVE',
              tier,
              current_period_start: periodStart,
              current_period_end: periodEnd,
              cancel_at_period_end: Boolean(event.cancel_at_period_end),
              updated_at: eventTimestamp,
            },
            { onConflict: 'provider_subscription_id' }
          )
          .select('id')
          .single();

        if (subError) {
          throw new InternalServerErrorException(
            `Failed to sync subscription record: ${subError.message}`
          );
        }

        // Synchronize Entitlements
        // If subscription is marked for cancellation at period end, it remains ACTIVE during the grace period
        const isGracePeriodActive = Boolean(event.cancel_at_period_end) && new Date(periodEnd).getTime() > Date.now();
        const isSubscriptionActive = event.status === 'ACTIVE' || isGracePeriodActive;
        await this.synchronizeUserEntitlement(
          resolvedUserId,
          isSubscriptionActive ? tier : 'FREE',
          isSubscriptionActive ? 'ACTIVE' : 'EXPIRED',
          subRecord.id,
          periodEnd
        );
        break;
      }

      case 'subscription.canceled': {
        const resolvedUserId = event.user_id;

        if (event.provider_subscription_id) {
          // Check existing subscription to defend against stale cancellation events
          const { data: existingSub } = await db
            .from('subscriptions')
            .select('id, user_id, status, tier, current_period_end, updated_at')
            .eq('provider_subscription_id', event.provider_subscription_id)
            .maybeSingle();

          if (existingSub && existingSub.updated_at && event.timestamp) {
            const incomingTime = new Date(event.timestamp).getTime();
            const existingTime = new Date(existingSub.updated_at).getTime();
            if (incomingTime < existingTime) {
              this.logger.warn(
                `[Monetization Ordering] Ignored stale subscription cancellation for [${event.provider_subscription_id}]. ` +
                `Incoming provider event timestamp (${event.timestamp}) < authoritative provider timestamp (${existingSub.updated_at}).`
              );
              return;
            }
          }

          // If cancel_at_period_end is true and current_period_end is still in the future,
          // user remains entitled until the end of their paid period.
          const isGracePeriod =
            Boolean(event.cancel_at_period_end) &&
            event.current_period_end &&
            new Date(event.current_period_end).getTime() > Date.now();

          const cancelTimestamp = event.timestamp || new Date().toISOString();

          // Update subscription status in database
          const { data: updatedSub, error: updateError } = await db
            .from('subscriptions')
            .update({
              status: 'CANCELED',
              cancel_at_period_end: Boolean(event.cancel_at_period_end),
              updated_at: cancelTimestamp,
            })
            .eq('provider_subscription_id', event.provider_subscription_id)
            .select('id, user_id, tier, current_period_end')
            .maybeSingle();

          if (updateError) {
            throw new InternalServerErrorException(
              `Failed to update canceled subscription: ${updateError.message}`
            );
          }

          const targetUserId = resolvedUserId || updatedSub?.user_id;
          if (targetUserId) {
            if (isGracePeriod) {
              // Maintain active entitlement until period end
              await this.synchronizeUserEntitlement(
                targetUserId,
                (updatedSub?.tier as EntitlementTier) || (event.tier as EntitlementTier) || 'PRO_LEARNER',
                'ACTIVE',
                updatedSub?.id || null,
                event.current_period_end
              );
            } else {
              // Revoke immediately if cancellation is immediate or period has lapsed
              await this.synchronizeUserEntitlement(
                targetUserId,
                'FREE',
                'REVOKED',
                null,
                null
              );
            }
          }
        } else if (resolvedUserId) {
          await this.synchronizeUserEntitlement(
            resolvedUserId,
            'FREE',
            'REVOKED',
            null,
            null
          );
        }
        break;
      }

      case 'payment.succeeded': {
        if (event.user_id && event.amount_cents) {
          // Record payment transaction ledger deterministically (replay-safe)
          const providerTxId =
            event.provider_transfer_id ||
            (deterministicEventRef
              ? `tx_${event.provider}_${deterministicEventRef}`
              : `tx_${event.provider}_${Date.now()}_${Math.random().toString(36).substring(7)}`);

          // Check if transaction was already recorded (idempotency defense on ledger)
          const { data: existingTx } = await db
            .from('payment_transactions')
            .select('id')
            .eq('provider_transaction_id', providerTxId)
            .maybeSingle();

          let recordedTxId = existingTx?.id || null;
          if (!existingTx) {
            const insertOp: any = db.from('payment_transactions').insert({
              user_id: event.user_id,
              provider: event.provider,
              provider_transaction_id: providerTxId,
              amount_cents: event.amount_cents,
              currency: event.currency || 'USD',
              status: 'SUCCEEDED',
              metadata: {
                tier: event.tier,
                subscription_id: event.provider_subscription_id,
                creator_id: event.creator_id,
              },
            });

            if (typeof insertOp?.select === 'function') {
              const selectedOp: any = insertOp.select('id');
              const res =
                typeof selectedOp?.maybeSingle === 'function'
                  ? await selectedOp.maybeSingle()
                  : typeof selectedOp?.single === 'function'
                  ? await selectedOp.single()
                  : await selectedOp;
              recordedTxId = res?.data?.id || null;
            } else {
              await insertOp;
            }
          }

          if (event.creator_id && this.creatorLedgerService) {
            await this.creatorLedgerService.recordEarningCredit({
              creatorId: event.creator_id,
              currency: event.currency || 'USD',
              grossMinorUnits: event.amount_cents,
              idempotencyKey: `earning:${event.provider}:${providerTxId}`,
              sourceTransactionId: recordedTxId,
              sourceWebhookEventId: inboxContext?.inboxEventId || null,
              metadata: {
                provider: event.provider,
                tier: event.tier || null,
              },
            });
          }
        }
        break;
      }

      case 'payment.failed': {
        if (event.user_id && event.amount_cents) {
          const providerTxId =
            event.provider_transfer_id ||
            (deterministicEventRef
              ? `tx_failed_${event.provider}_${deterministicEventRef}`
              : `tx_failed_${event.provider}_${event.user_id}_${event.timestamp}`);
          await db.from('payment_transactions').upsert(
            {
              user_id: event.user_id,
              provider: event.provider,
              provider_transaction_id: providerTxId,
              amount_cents: event.amount_cents,
              currency: event.currency || 'USD',
              status: 'FAILED',
              metadata: {
                subscription_id: event.provider_subscription_id,
                source_event_id: deterministicEventRef || null,
              },
            },
            { onConflict: 'provider,provider_transaction_id', ignoreDuplicates: true }
          );
        }
        break;
      }

      case 'payment.refunded': {
        if (event.user_id) {
          const providerTxId =
            event.provider_transfer_id ||
            (deterministicEventRef
              ? `rf_${event.provider}_${deterministicEventRef}`
              : `rf_${event.provider}_${Date.now()}_${Math.random().toString(36).substring(7)}`);

          // Check if refund transaction was already recorded (prevents double-counting duplicate refunds)
          const { data: existingRefund } = await db
            .from('payment_transactions')
            .select('id')
            .eq('provider_transaction_id', providerTxId)
            .maybeSingle();

          let recordedRefundId = existingRefund?.id || null;
          if (!existingRefund) {
            const refundInsertOp: any = db.from('payment_transactions').insert({
              user_id: event.user_id,
              provider: event.provider,
              provider_transaction_id: providerTxId,
              amount_cents: event.amount_cents || 0,
              currency: event.currency || 'USD',
              status: 'REFUNDED',
              metadata: {
                tier: event.tier,
                subscription_id: event.provider_subscription_id,
                creator_id: event.creator_id,
                is_partial_refund: Boolean(event.is_partial_refund),
                refund_reason: event.refund_reason,
              },
            });

            if (typeof refundInsertOp?.select === 'function') {
              const selectedOp: any = refundInsertOp.select('id');
              const res =
                typeof selectedOp?.maybeSingle === 'function'
                  ? await selectedOp.maybeSingle()
                  : typeof selectedOp?.single === 'function'
                  ? await selectedOp.single()
                  : await selectedOp;
              recordedRefundId = res?.data?.id || null;
            } else {
              await refundInsertOp;
            }
          }

          if (event.creator_id && event.amount_cents && event.amount_cents > 0 && this.creatorLedgerService) {
            await this.creatorLedgerService.recordRefundReversal({
              creatorId: event.creator_id,
              currency: event.currency || 'USD',
              refundGrossMinorUnits: event.amount_cents,
              idempotencyKey: `refund:${event.provider}:${providerTxId}`,
              sourceTransactionId: recordedRefundId,
              metadata: {
                provider: event.provider,
                is_partial_refund: Boolean(event.is_partial_refund),
              },
            });
          }

          // Business Policy: Full refunds revoke active subscription entitlements immediately.
          // Partial refunds (e.g. promotional adjustments, partial credit) do NOT revoke full tier access!
          if (event.provider_subscription_id && !event.is_partial_refund) {
            await this.synchronizeUserEntitlement(
              event.user_id,
              'FREE',
              'REVOKED',
              null,
              null
            );
          } else if (event.is_partial_refund) {
            this.logger.log(
              `[Monetization Refund] Partial refund of ${event.amount_cents} ${event.currency} processed for user ${event.user_id}. Entitlements preserved.`
            );
          }
        }
        break;
      }

      case 'payment.disputed': {
        if (event.creator_id && event.amount_cents && event.amount_cents > 0 && this.creatorLedgerService) {
          const split = this.creatorLedgerService.calculateRevenueSplit(event.amount_cents);
          const refId = event.provider_transfer_id || `disp_${event.provider}_${event.timestamp}`;
          await this.creatorLedgerService.recordDisputeHold({
            creatorId: event.creator_id,
            currency: event.currency || 'USD',
            disputedNetMinorUnits: split.creatorNetMinorUnits,
            idempotencyKey: `dispute_hold:${event.provider}:${refId}`,
            metadata: { provider: event.provider },
          });
        }
        break;
      }

      case 'dispute.won':
      case 'dispute.lost': {
        if (event.creator_id && event.amount_cents && event.amount_cents > 0 && this.creatorLedgerService) {
          const split = this.creatorLedgerService.calculateRevenueSplit(event.amount_cents);
          const refId = event.provider_transfer_id || `disp_${event.provider}_${event.timestamp}`;
          const holdIdempotencyKey = `dispute_hold:${event.provider}:${refId}`;
          const { data: holdRow } = await db
            .from('creator_ledger_entries')
            .select('id')
            .eq('idempotency_key', holdIdempotencyKey)
            .maybeSingle();

          await this.creatorLedgerService.recordDisputeResolution({
            creatorId: event.creator_id,
            currency: event.currency || 'USD',
            amountNetMinorUnits: split.creatorNetMinorUnits,
            outcome: event.event === 'dispute.won' ? 'WON' : 'LOST',
            holdEntryId: holdRow?.id,
            sourceWebhookEventId: deterministicEventRef,
            idempotencyKeyPrefix: `dispute_res:${event.provider}:${refId}`,
            metadata: { provider: event.provider },
          });
        }
        break;
      }

      case 'payout.processed':
      case 'payout.failed': {
        this.logger.warn(
          `[Monetization Security] Ignored legacy ${event.event} webhook for creator [${event.creator_id || 'unknown'}]: live payout execution is disabled until P1 Gate 2 PSP onboarding.`
        );
        break;
      }
    }
  }

  /**
   * Synchronizes user entitlements strictly on the server based on authoritative billing records.
   */
  async synchronizeUserEntitlement(
    userId: string,
    tier: EntitlementTier,
    status: 'ACTIVE' | 'EXPIRED' | 'REVOKED',
    subscriptionId?: string | null,
    expiresAt?: string | null
  ): Promise<UserEntitlement> {
    const db = this.databaseService.getAdminClient();
    const features = TIER_ENTITLEMENT_FEATURES[tier] || TIER_ENTITLEMENT_FEATURES.FREE;

    const { data, error } = await db
      .from('user_entitlements')
      .upsert(
        {
          user_id: userId,
          tier,
          features,
          status,
          active_subscription_id: subscriptionId || null,
          expires_at: expiresAt || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
      .select('*')
      .single();

    if (error) {
      throw new InternalServerErrorException(
        `Failed to synchronize user entitlement: ${error.message}`
      );
    }

    return data as UserEntitlement;
  }

  private async isVerifiedFounder(userId: string): Promise<boolean> {
    if (!isPinnedFounderUser(userId)) {
      return false;
    }

    const db = this.databaseService.getAdminClient();
    const { data: profile, error } = await db
      .from('profiles')
      .select('role, is_banned, is_tombstoned')
      .eq('id', userId)
      .maybeSingle();

    return Boolean(
      !error &&
        profile &&
        profile.role === 'FOUNDER' &&
        !profile.is_banned &&
        !profile.is_tombstoned
    );
  }

  /**
   * Retrieves the authoritative entitlement for an authenticated user.
   */
  async getUserEntitlement(userId: string): Promise<UserEntitlement> {
    if (await this.isVerifiedFounder(userId)) {
      return {
        id: 'founder-permanent-enterprise',
        user_id: userId,
        tier: 'ENTERPRISE',
        features: TIER_ENTITLEMENT_FEATURES.ENTERPRISE,
        status: 'ACTIVE',
        updated_at: new Date().toISOString(),
      };
    }

    const db = this.databaseService.getAdminClient();

    const { data, error } = await db
      .from('user_entitlements')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      throw new InternalServerErrorException(
        `Failed to retrieve user entitlement: ${error.message}`
      );
    }

    if (!data) {
      // Return default FREE tier entitlement if user hasn't had an explicit record
      return {
        id: 'default-free',
        user_id: userId,
        tier: 'FREE',
        features: TIER_ENTITLEMENT_FEATURES.FREE,
        status: 'ACTIVE',
        updated_at: new Date().toISOString(),
      };
    }

    return data as UserEntitlement;
  }

  /**
   * Orchestrates the creation of a hosted checkout session for either a subscription tier or individual course.
   * Enforces:
   * 1. URL validation against open-redirect attacks.
   * 2. Integer pricing validation and authoritative pricing resolution (never trust client amounts).
   * 3. Attaches trusted server-side user and product metadata.
   */
  async createCheckoutSession(
    userId: string,
    request: CheckoutSessionRequest
  ): Promise<CheckoutSessionResponse> {
    const db = this.databaseService.getAdminClient();

    // 1. Open-Redirect Validation
    this.validateRedirectUrl(request.success_url, 'success_url');
    this.validateRedirectUrl(request.cancel_url, 'cancel_url');

    const provider: PaymentProvider = request.provider || 'STRIPE';
    const adapter = this.adapterRegistry.getAdapter(provider);
    if (!adapter) {
      throw new BadRequestException(`Unsupported payment provider: ${provider}`);
    }

    let amountCents = 0;
    let currency = 'USD';
    let productName = '';
    const metadata: Record<string, string> = {
      user_id: userId,
    };

    if (request.tier) {
      if (!['PRO_LEARNER', 'CREATOR_PRO', 'ENTERPRISE'].includes(request.tier)) {
        throw new BadRequestException(`Invalid subscription tier: ${request.tier}`);
      }
      amountCents = TIER_PRICING_CENTS[request.tier];
      productName = `Learnova ${request.tier.replace('_', ' ')} Subscription`;
      metadata.tier = request.tier;
    } else if (request.course_id) {
      // Look up course to get authoritative price
      const { data: course, error: courseError } = await db
        .from('courses')
        .select('id, title, price_cents, tier, instructor_id, is_published')
        .eq('id', request.course_id)
        .maybeSingle();

      if (courseError || !course) {
        throw new NotFoundException(`Course not found: ${request.course_id}`);
      }

      if (!course.is_published) {
        throw new BadRequestException('Cannot purchase an unpublished course.');
      }

      if (course.tier === 'FREE' || !course.price_cents || course.price_cents === 0) {
        throw new BadRequestException('This course is free. No checkout session required.');
      }

      if (this.creatorEligibilityService) {
        await this.creatorEligibilityService.assertCanAuthorPaidCourse(course.instructor_id);
      }

      amountCents = course.price_cents;
      productName = `Course: ${course.title}`;
      metadata.course_id = course.id;
      metadata.creator_id = course.instructor_id;
    } else {
      throw new BadRequestException('Checkout session requires either a subscription tier or course_id.');
    }

    // 2. Delegate to Provider Adapter
    const sessionResponse = await adapter.createCheckoutSession({
      userId,
      amountCents,
      currency,
      productName,
      successUrl: request.success_url,
      cancelUrl: request.cancel_url,
      metadata,
    });

    // 3. Structured Audit Trail
    await this.logMonetizationAuditEvent('CHECKOUT_SESSION_CREATED', userId, {
      provider,
      sessionId: sessionResponse.session_id,
      amountCents,
      productName,
      tier: request.tier,
      courseId: request.course_id,
    });

    return sessionResponse;
  }

  /**
   * Aggregates authoritative financial and payout metrics for a creator.
   * Uses the immutable multi-currency CreatorLedgerService when injected.
   */
  async getCreatorEarningsSummary(creatorId: string): Promise<CreatorEarningsSummary> {
    if (this.creatorLedgerService) {
      return this.creatorLedgerService.getCreatorLedgerSummary(creatorId);
    }

    if (process.env.NODE_ENV === 'production') {
      throw new InternalServerErrorException(
        'Authoritative CreatorLedgerService is required in production.'
      );
    }

    const db = this.databaseService.getAdminClient();

    // 1. Fetch transactions where creator_id matches metadata
    const { data: transactions, error: txError } = await db
      .from('payment_transactions')
      .select('amount_cents, status, metadata')
      .order('created_at', { ascending: false });

    if (txError) {
      this.logger.error(`Failed to fetch transactions for creator earnings: ${txError.message}`);
      throw new InternalServerErrorException('Failed to calculate creator earnings.');
    }

    // Filter transactions belonging to this creator
    const creatorTxs = (transactions || []).filter(
      (tx) => tx.metadata?.creator_id === creatorId
    );

    let totalGrossCents = 0;
    for (const tx of creatorTxs) {
      if (tx.status === 'SUCCEEDED') {
        totalGrossCents += tx.amount_cents || 0;
      } else if (tx.status === 'REFUNDED') {
        totalGrossCents -= tx.amount_cents || 0;
      }
    }
    // Prevent negative gross from excessive refunds
    if (totalGrossCents < 0) totalGrossCents = 0;

    // Apply integer revenue split arithmetic
    // 85% to creator, 15% platform infrastructure
    const totalPlatformFeeCents = Math.round(
      totalGrossCents * PLATFORM_REVENUE_SPLIT.PLATFORM_FEE_PERCENTAGE
    );
    const totalNetCents = totalGrossCents - totalPlatformFeeCents;

    // 2. Fetch creator payout records
    const { data: payouts, error: payoutError } = await db
      .from('creator_payout_records')
      .select('*')
      .eq('creator_id', creatorId)
      .order('created_at', { ascending: false });

    if (payoutError) {
      this.logger.error(`Failed to fetch payout records for creator: ${payoutError.message}`);
      throw new InternalServerErrorException('Failed to fetch payout records.');
    }

    const payoutRecords = payouts || [];
    let lifetimePaidCents = 0;
    let pendingPayoutCents = 0;

    for (const p of payoutRecords) {
      if (p.status === 'PAID') {
        lifetimePaidCents += p.amount_cents || 0;
      } else if (p.status === 'PENDING' || p.status === 'PROCESSING') {
        pendingPayoutCents += p.amount_cents || 0;
      }
    }

    const availableBalanceCents = Math.max(0, totalNetCents - lifetimePaidCents - pendingPayoutCents);

    return {
      creator_id: creatorId,
      currency: 'USD',
      total_gross_cents: totalGrossCents,
      total_platform_fee_cents: totalPlatformFeeCents,
      total_net_cents: totalNetCents,
      available_balance_cents: availableBalanceCents,
      pending_payout_cents: pendingPayoutCents,
      lifetime_paid_cents: lifetimePaidCents,
      can_receive_payouts: false,
      payout_records: payoutRecords,
    };
  }

  /**
   * Validates redirect URLs to prevent Open Redirect attacks.
   * Permits relative paths or approved application origin URLs.
   */
  private validateRedirectUrl(urlStr: string, fieldName: string): void {
    if (!urlStr || typeof urlStr !== 'string') {
      throw new BadRequestException(`Missing or invalid ${fieldName}`);
    }

    // Allow relative paths starting with /
    if (urlStr.startsWith('/') && !urlStr.startsWith('//')) {
      return;
    }

    try {
      const parsed = new URL(urlStr);
      // Only allow http/https protocols
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new BadRequestException(`Invalid protocol in ${fieldName}. Only HTTP(S) permitted.`);
      }

      // Check against allowed hostnames
      const allowedHosts = [
        'localhost',
        '127.0.0.1',
        'learnova.edu',
        'app.learnova.edu',
        'staging.learnova.edu',
      ];

      const isAllowed = allowedHosts.some(
        (host) => parsed.hostname === host || parsed.hostname.endsWith(`.${host}`)
      );

      if (!isAllowed) {
        throw new BadRequestException(
          `Untrusted redirect domain in ${fieldName}: ${parsed.hostname}. Open redirects are prohibited.`
        );
      }
    } catch (err: any) {
      if (err instanceof BadRequestException) throw err;
      throw new BadRequestException(`Malformed URL in ${fieldName}: ${err.message}`);
    }
  }

  /**
   * Checks if a user has access to a specific premium course.
   * Access is granted if:
   * 1. The user has an active ENTERPRISE entitlement tier (unlimited platform access).
   * 2. The user has an active PRO_LEARNER or CREATOR_PRO subscription AND the course is designated for that tier.
   * 3. The user has a verified SUCCEEDED one-time payment transaction for this specific course.
   */
  async verifyCourseAccessEntitlement(userId: string, courseId: string): Promise<boolean> {
    if (await this.isVerifiedFounder(userId)) {
      return true;
    }

    const db = this.databaseService.getAdminClient();

    // 1. Check user entitlement tier
    const entitlement = await this.getUserEntitlement(userId);
    if (entitlement.status === 'ACTIVE') {
      if (entitlement.tier === 'ENTERPRISE') {
        return true;
      }
      if (entitlement.tier === 'PRO_LEARNER' || entitlement.tier === 'CREATOR_PRO') {
        // Check if course allows tier-based enrollment
        const { data: course } = await db
          .from('courses')
          .select('tier')
          .eq('id', courseId)
          .maybeSingle();

        if (course && course.tier !== 'PREMIUM') {
          return true;
        }
      }
    }

    // 2. Check for individual course purchase transaction
    const { data: transactions } = await db
      .from('payment_transactions')
      .select('id, status, metadata')
      .eq('user_id', userId)
      .eq('status', 'SUCCEEDED');

    if (transactions) {
      const hasPurchased = transactions.some(
        (tx) => tx.metadata?.course_id === courseId
      );
      if (hasPurchased) return true;
    }

    return false;
  }
  private async logMonetizationAuditEvent(
    action: string,
    actorId: string,
    metadata: Record<string, unknown>
  ): Promise<void> {
    try {
      const db = this.databaseService.getAdminClient();
      await db.from('system_audit_logs').insert({
        actor_id: actorId === 'system' ? null : actorId,
        action,
        entity_type: 'MONETIZATION',
        entity_id: (metadata.providerEventId as string) || (metadata.subscriptionId as string),
        metadata,
      });
    } catch (auditErr: any) {
      this.logger.warn(`Failed to write monetization audit log: ${auditErr.message}`);
    }
  }

  /**
   * Recursively sanitizes webhook payloads to guarantee zero card/token storage.
   */
  private sanitizeWebhookPayload(payload: any): any {
    if (!payload || typeof payload !== 'object') {
      return payload;
    }

    const sensitiveFields = [
      'card',
      'source',
      'token',
      'cvc',
      'cvv',
      'password',
      'secret',
      'number',
      'exp_month',
      'exp_year',
      'pin',
      'bank_account',
    ];

    const sanitized = Array.isArray(payload) ? [...payload] : { ...payload };

    for (const key of Object.keys(sanitized)) {
      if (sensitiveFields.includes(key.toLowerCase())) {
        sanitized[key] = '[REDACTED_SENSITIVE_PAYMENT_DATA]';
      } else if (typeof sanitized[key] === 'object') {
        sanitized[key] = this.sanitizeWebhookPayload(sanitized[key]);
      }
    }

    return sanitized;
  }
}
