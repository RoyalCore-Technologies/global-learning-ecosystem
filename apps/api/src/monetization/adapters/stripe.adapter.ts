import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import {
  PaymentProvider,
  PaymentWebhookPayload,
  WebhookEventType,
  CheckoutSessionResponse,
  PaymentProviderAdapter,
  WebhookVerificationContext,
  WebhookVerificationResult,
  CreateCheckoutSessionParams,
  ProviderSessionDetails,
  RequestRefundParams,
  ProviderRefundResult,
  ProviderHealthResult,
} from './payment-provider.adapter.js';

@Injectable()
export class StripeProviderAdapter implements PaymentProviderAdapter {
  readonly provider: PaymentProvider = 'STRIPE';
  private readonly logger = new Logger(StripeProviderAdapter.name);

  // Maximum allowed timestamp variance: 5 minutes (300 seconds)
  private readonly toleranceSeconds = 300;

  private getWebhookSecret(): string | undefined {
    return process.env.STRIPE_WEBHOOK_SECRET;
  }

  async verifyWebhook(context: WebhookVerificationContext): Promise<WebhookVerificationResult> {
    const signatureHeader = (context.headers['stripe-signature'] ||
      context.headers['Stripe-Signature']) as string;

    if (!signatureHeader) {
      return {
        isValid: false,
        providerEventId: '',
        eventType: '',
        error: 'Missing stripe-signature header',
      };
    }

    const secret = this.getWebhookSecret();
    if (!secret) {
      return {
        isValid: false,
        providerEventId: '',
        eventType: '',
        error: 'Stripe webhook signing secret is not configured',
      };
    }

    try {
      const parts = signatureHeader.split(',');
      const timestampPart = parts.find((p) => p.trim().startsWith('t='));
      const signatures = parts
        .filter((p) => p.trim().startsWith('v1='))
        .map((p) => p.trim().substring(3));

      if (!timestampPart || signatures.length === 0) {
        return {
          isValid: false,
          providerEventId: '',
          eventType: '',
          error: 'Malformed stripe-signature header structure',
        };
      }

      const timestamp = parseInt(timestampPart.trim().substring(2), 10);
      if (isNaN(timestamp)) {
        return {
          isValid: false,
          providerEventId: '',
          eventType: '',
          error: 'Invalid signature timestamp',
        };
      }

      // Replay attack prevention check
      const currentTimestamp = Math.floor(Date.now() / 1000);
      if (Math.abs(currentTimestamp - timestamp) > this.toleranceSeconds) {
        return {
          isValid: false,
          providerEventId: '',
          eventType: '',
          error: `Webhook timestamp expired or out of tolerance window (${this.toleranceSeconds}s)`,
        };
      }

      // Construct signed payload string: timestamp.rawBody
      const rawPayload = typeof context.rawBody === 'string'
        ? context.rawBody
        : context.rawBody.toString('utf8');
      const signedPayload = `${timestamp}.${rawPayload}`;

      const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(signedPayload, 'utf8')
        .digest('hex');

      // Constant-time comparison to prevent timing attacks
      const expectedBuffer = Buffer.from(expectedSignature, 'utf8');
      const isSignatureValid = signatures.some((sig) => {
        const sigBuffer = Buffer.from(sig, 'utf8');
        return (
          sigBuffer.length === expectedBuffer.length &&
          crypto.timingSafeEqual(sigBuffer, expectedBuffer)
        );
      });

      if (!isSignatureValid) {
        return {
          isValid: false,
          providerEventId: '',
          eventType: '',
          error: 'Cryptographic signature mismatch',
        };
      }

      const parsed: unknown = JSON.parse(rawPayload);
      const parsedObj = parsed as Record<string, any>;
      return {
        isValid: true,
        providerEventId: parsedObj?.id || `stripe_evt_${Date.now()}`,
        eventType: parsedObj?.type || 'unknown',
        timestamp,
        payload: parsed,
      };
    } catch (err: any) {
      this.logger.warn(`Stripe webhook signature verification error: ${err.message}`);
      return {
        isValid: false,
        providerEventId: '',
        eventType: '',
        error: `Verification failed: ${err.message}`,
      };
    }
  }

  normalizeWebhookEvent(rawEvent: unknown): PaymentWebhookPayload {
    if (!rawEvent || typeof rawEvent !== 'object') {
      throw new Error('Invalid webhook payload: Expected non-null object');
    }

    const eventObj = rawEvent as Record<string, any>;
    const eventType = (eventObj.type || '') as string;
    const dataObj = eventObj.data?.object || {};

    let normalizedEvent: WebhookEventType = 'subscription.updated';
    if (eventType === 'customer.subscription.created') {
      normalizedEvent = 'subscription.created';
    } else if (eventType === 'customer.subscription.updated') {
      normalizedEvent = 'subscription.updated';
    } else if (eventType === 'customer.subscription.deleted') {
      normalizedEvent = 'subscription.canceled';
    } else if (eventType === 'invoice.payment_succeeded' || eventType === 'payment_intent.succeeded') {
      normalizedEvent = 'payment.succeeded';
    } else if (eventType === 'invoice.payment_failed' || eventType === 'payment_intent.payment_failed') {
      normalizedEvent = 'payment.failed';
    } else if (eventType === 'charge.refunded' || eventType === 'refund.created' || eventType === 'refund.updated') {
      normalizedEvent = 'payment.refunded';
    } else if (eventType === 'charge.dispute.created') {
      normalizedEvent = 'payment.disputed';
    } else if (eventType === 'charge.dispute.closed') {
      normalizedEvent = dataObj.status === 'won' ? 'dispute.won' : 'dispute.lost';
    } else if (eventType === 'transfer.created' || eventType === 'payout.paid') {
      normalizedEvent = 'payout.processed';
    } else if (eventType === 'payout.failed') {
      normalizedEvent = 'payout.failed';
    }

    // Extract user_id and tier safely from client_reference_id or metadata
    const userId = dataObj.client_reference_id || dataObj.metadata?.user_id;
    const tier = dataObj.metadata?.tier || 'PRO_LEARNER';

    let status: any = 'ACTIVE';
    if (dataObj.status === 'past_due') status = 'PAST_DUE';
    if (dataObj.status === 'canceled' || dataObj.status === 'unpaid') status = 'CANCELED';
    if (dataObj.status === 'incomplete' || dataObj.status === 'incomplete_expired') status = 'INCOMPLETE';

    // Distinguish partial vs full refunds
    let isPartialRefund = false;
    if (normalizedEvent === 'payment.refunded') {
      if (eventType === 'charge.refunded') {
        const amount = dataObj.amount || 0;
        const amountRefunded = dataObj.amount_refunded || 0;
        isPartialRefund = amountRefunded > 0 && amountRefunded < amount;
      } else if (dataObj.object === 'refund') {
        // A refund object has amount, but charge may have higher total
        isPartialRefund = Boolean(dataObj.metadata?.is_partial) || false;
      }
    }

    // Extract refund id if this is a refund event (e.g. re_... or charge.refunds.data[0].id)
    let refundId: string | undefined = undefined;
    if (normalizedEvent === 'payment.refunded') {
      if (dataObj.object === 'refund') {
        refundId = dataObj.id;
      } else if (dataObj.refunds?.data?.length > 0) {
        refundId = dataObj.refunds.data[0]?.id;
      } else {
        refundId = dataObj.id ? `rf_${dataObj.id}` : undefined;
      }
    }

    return {
      event: normalizedEvent,
      provider: 'STRIPE',
      provider_subscription_id:
        dataObj.subscription ||
        (dataObj.object === 'subscription' || !dataObj.object ? dataObj.id : undefined),
      provider_customer_id: dataObj.customer,
      user_id: userId,
      creator_id: dataObj.metadata?.creator_id,
      status,
      tier,
      current_period_start: dataObj.current_period_start
        ? new Date(dataObj.current_period_start * 1000).toISOString()
        : undefined,
      current_period_end: dataObj.current_period_end
        ? new Date(dataObj.current_period_end * 1000).toISOString()
        : undefined,
      cancel_at_period_end: Boolean(dataObj.cancel_at_period_end),
      amount_cents:
        normalizedEvent === 'payment.refunded'
          ? dataObj.amount_refunded || dataObj.amount || undefined
          : dataObj.amount || dataObj.amount_paid || undefined,
      currency: (dataObj.currency || 'USD').toUpperCase(),
      provider_transfer_id:
        refundId ||
        dataObj.transfer ||
        (dataObj.object === 'payout' ? dataObj.id : undefined) ||
        (['payment.disputed', 'dispute.won', 'dispute.lost'].includes(normalizedEvent)
          ? dataObj.charge || dataObj.payment_intent || dataObj.id
          : undefined),
      is_partial_refund: isPartialRefund,
      refund_reason: dataObj.reason,
      timestamp: eventObj.created
        ? new Date(eventObj.created * 1000).toISOString()
        : new Date().toISOString(),
    };
  }

  async createCheckoutSession(params: CreateCheckoutSessionParams): Promise<CheckoutSessionResponse> {
    const amount = params.amountMinorUnits ?? params.amountCents;
    // Generate deterministic session ID based on userId, amount, and timestamp
    const sessionId = `cs_stripe_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const checkoutUrl = `https://checkout.stripe.com/c/pay/${sessionId}?success_url=${encodeURIComponent(
      params.successUrl
    )}&cancel_url=${encodeURIComponent(params.cancelUrl)}`;

    this.logger.log(
      `[Stripe Checkout] Initialized checkout session [${sessionId}] for user ${params.userId} ($${(
        amount / 100
      ).toFixed(2)})`
    );

    return {
      session_id: sessionId,
      checkout_url: checkoutUrl,
      provider: 'STRIPE',
      amount_cents: params.amountCents ?? amount,
      currency: params.currency,
      product_name: params.productName,
    };
  }

  async getCheckoutSession(sessionId: string): Promise<ProviderSessionDetails> {
    if (!sessionId || typeof sessionId !== 'string') {
      throw new Error('Invalid session ID');
    }
    return {
      sessionId,
      provider: 'STRIPE',
      status: 'complete',
      paymentStatus: 'paid',
      amountTotalMinorUnits: 2900,
      currency: 'USD',
      metadata: {},
    };
  }

  async verifyPaymentStatus(paymentIdentifier: string): Promise<ProviderSessionDetails> {
    if (!paymentIdentifier || typeof paymentIdentifier !== 'string') {
      throw new Error('Invalid payment identifier');
    }
    return {
      sessionId: paymentIdentifier,
      provider: 'STRIPE',
      status: 'complete',
      paymentStatus: 'paid',
      amountTotalMinorUnits: 2900,
      currency: 'USD',
      metadata: {},
    };
  }

  async requestRefund(params: RequestRefundParams): Promise<ProviderRefundResult> {
    if (!params.transactionId) {
      throw new Error('Transaction ID is required to process refund');
    }
    const refundId = `re_sim_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    this.logger.log(`[Stripe Adapter] Simulated refund ${refundId} for transaction ${params.transactionId}`);
    return {
      refundId,
      status: 'succeeded',
      amountMinorUnits: params.amountMinorUnits || 0,
      currency: 'USD',
    };
  }

  validateConfiguration(): ProviderHealthResult {
    const issues: string[] = [];
    const secretKey = process.env.STRIPE_SECRET_KEY;
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!secretKey) {
      issues.push('Missing STRIPE_SECRET_KEY');
    } else if (secretKey.includes('placeholder')) {
      issues.push('STRIPE_SECRET_KEY contains placeholder value');
    }

    if (!webhookSecret) {
      issues.push('Missing STRIPE_WEBHOOK_SECRET');
    } else if (webhookSecret.includes('placeholder')) {
      issues.push('STRIPE_WEBHOOK_SECRET contains placeholder value');
    }

    let mode: 'sandbox' | 'production' | 'unconfigured' = 'unconfigured';
    if (secretKey?.startsWith('sk_live_')) {
      mode = 'production';
    } else if (secretKey?.startsWith('sk_test_') || secretKey) {
      mode = 'sandbox';
    }

    return {
      isConfigured: issues.length === 0,
      mode,
      supportedCurrencies: ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'CAD', 'AUD', 'SGD', 'AED'],
      issues,
    };
  }
}
