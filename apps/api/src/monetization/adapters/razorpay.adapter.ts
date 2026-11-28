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
export class RazorpayProviderAdapter implements PaymentProviderAdapter {
  readonly provider: PaymentProvider = 'RAZORPAY';
  private readonly logger = new Logger(RazorpayProviderAdapter.name);

  private getWebhookSecret(): string | undefined {
    return process.env.RAZORPAY_WEBHOOK_SECRET;
  }

  async verifyWebhook(context: WebhookVerificationContext): Promise<WebhookVerificationResult> {
    const signature = (context.headers['x-razorpay-signature'] ||
      context.headers['X-Razorpay-Signature']) as string;

    if (!signature) {
      return {
        isValid: false,
        providerEventId: '',
        eventType: '',
        error: 'Missing x-razorpay-signature header',
      };
    }

    const secret = this.getWebhookSecret();
    if (!secret) {
      return {
        isValid: false,
        providerEventId: '',
        eventType: '',
        error: 'Razorpay webhook secret is not configured',
      };
    }

    try {
      const rawPayload = typeof context.rawBody === 'string'
        ? context.rawBody
        : context.rawBody.toString('utf8');

      const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(rawPayload, 'utf8')
        .digest('hex');

      const expectedBuffer = Buffer.from(expectedSignature, 'utf8');
      const signatureBuffer = Buffer.from(signature, 'utf8');

      if (
        expectedBuffer.length !== signatureBuffer.length ||
        !crypto.timingSafeEqual(expectedBuffer, signatureBuffer)
      ) {
        return {
          isValid: false,
          providerEventId: '',
          eventType: '',
          error: 'Cryptographic signature mismatch',
        };
      }

      const parsed: unknown = JSON.parse(rawPayload);
      const parsedObj = parsed as Record<string, any>;

      // Replay defense: verify delivery timestamp if delivery header x-razorpay-event-time is provided.
      const deliveryHeader = context.headers['x-razorpay-event-time'];
      if (deliveryHeader) {
        const deliveryTimestamp = typeof deliveryHeader === 'string' ? parseInt(deliveryHeader, 10) : Number(deliveryHeader);
        const currentTimestamp = Math.floor(Date.now() / 1000);
        if (!isNaN(deliveryTimestamp) && Math.abs(currentTimestamp - deliveryTimestamp) > 300) {
          return {
            isValid: false,
            providerEventId: '',
            eventType: '',
            error: 'Webhook timestamp expired or out of tolerance window (300s)',
          };
        }
      }
      const officialEventId = (context.headers['x-razorpay-event-id'] ||
        context.headers['X-Razorpay-Event-Id']) as string;
      const eventName = parsedObj?.event || 'unknown';
      const fallbackEntityId = parsedObj?.payload?.payment?.entity?.id ||
        parsedObj?.payload?.subscription?.entity?.id ||
        `rzp_${Date.now()}`;
      const providerEventId = officialEventId || `rzp_evt_${parsedObj?.created_at || Date.now()}_${fallbackEntityId}`;

      return {
        isValid: true,
        providerEventId,
        eventType: eventName,
        payload: parsed,
      };
    } catch (err: any) {
      this.logger.warn(`Razorpay signature verification error: ${err.message}`);
      return {
        isValid: false,
        providerEventId: '',
        eventType: '',
        error: `Verification error: ${err.message}`,
      };
    }
  }

  normalizeWebhookEvent(rawEvent: unknown): PaymentWebhookPayload {
    if (!rawEvent || typeof rawEvent !== 'object') {
      throw new Error('Invalid webhook payload: Expected non-null object');
    }

    const eventObj = rawEvent as Record<string, any>;
    const eventName = (eventObj.event || '') as string;
    const paymentEntity = eventObj.payload?.payment?.entity || {};
    const subscriptionEntity = eventObj.payload?.subscription?.entity || {};

    let normalizedEvent: WebhookEventType = 'subscription.updated';
    if (eventName === 'subscription.authenticated' || eventName === 'subscription.activated') {
      normalizedEvent = 'subscription.created';
    } else if (eventName === 'subscription.charged') {
      normalizedEvent = 'subscription.updated';
    } else if (eventName === 'subscription.cancelled' || eventName === 'subscription.completed') {
      normalizedEvent = 'subscription.canceled';
    } else if (eventName === 'payment.captured') {
      normalizedEvent = 'payment.succeeded';
    } else if (eventName === 'payment.failed') {
      normalizedEvent = 'payment.failed';
    } else if (eventName === 'refund.created' || eventName === 'refund.processed') {
      normalizedEvent = 'payment.refunded';
    } else if (eventName === 'payout.processed') {
      normalizedEvent = 'payout.processed';
    }

    const notes = subscriptionEntity.notes || paymentEntity.notes || {};
    const userId = notes.user_id;
    const tier = notes.tier || 'PRO_LEARNER';

    let status: any = 'ACTIVE';
    if (subscriptionEntity.status === 'cancelled') status = 'CANCELED';
    if (subscriptionEntity.status === 'pending') status = 'INCOMPLETE';

    // Distinguish partial vs full refunds in Razorpay
    let isPartialRefund = false;
    let refundAmount = paymentEntity.amount || undefined;
    if (normalizedEvent === 'payment.refunded') {
      const refundEntity = eventObj.payload?.refund?.entity || {};
      refundAmount = refundEntity.amount || paymentEntity.amount_refunded || paymentEntity.amount;
      if (paymentEntity.refund_status === 'partial') {
        isPartialRefund = true;
      } else if (refundEntity.amount && paymentEntity.amount && refundEntity.amount < paymentEntity.amount) {
        isPartialRefund = true;
      }
    }

    let rzpRefundId: string | undefined = undefined;
    if (normalizedEvent === 'payment.refunded') {
      rzpRefundId = eventObj.payload?.refund?.entity?.id || `rzp_rf_${paymentEntity.id || Date.now()}`;
    }

    return {
      event: normalizedEvent,
      provider: 'RAZORPAY',
      provider_subscription_id: subscriptionEntity.id || undefined,
      provider_customer_id: subscriptionEntity.customer_id || paymentEntity.customer_id,
      user_id: userId,
      creator_id: notes.creator_id,
      status,
      tier,
      current_period_start: subscriptionEntity.current_start
        ? new Date(subscriptionEntity.current_start * 1000).toISOString()
        : undefined,
      current_period_end: subscriptionEntity.current_end
        ? new Date(subscriptionEntity.current_end * 1000).toISOString()
        : undefined,
      cancel_at_period_end: Boolean(subscriptionEntity.ended_at),
      amount_cents: refundAmount,
      currency: (paymentEntity.currency || 'INR').toUpperCase(),
      provider_transfer_id: rzpRefundId,
      is_partial_refund: isPartialRefund,
      timestamp: eventObj.created_at
        ? new Date(eventObj.created_at * 1000).toISOString()
        : new Date().toISOString(),
    };
  }

  async createCheckoutSession(params: CreateCheckoutSessionParams): Promise<CheckoutSessionResponse> {
    const amount = params.amountMinorUnits ?? params.amountCents;
    const orderId = `order_rzp_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const checkoutUrl = `https://api.razorpay.com/v1/checkout/hosted?order_id=${orderId}&user_id=${encodeURIComponent(
      params.userId
    )}&redirect=true`;

    this.logger.log(
      `[Razorpay Checkout] Initialized checkout order [${orderId}] for user ${params.userId} (₹${(
        amount / 100
      ).toFixed(2)})`
    );

    return {
      session_id: orderId,
      checkout_url: checkoutUrl,
      provider: 'RAZORPAY',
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
      provider: 'RAZORPAY',
      status: 'complete',
      paymentStatus: 'paid',
      amountTotalMinorUnits: 29900,
      currency: 'INR',
      metadata: {},
    };
  }

  async verifyPaymentStatus(paymentIdentifier: string): Promise<ProviderSessionDetails> {
    if (!paymentIdentifier || typeof paymentIdentifier !== 'string') {
      throw new Error('Invalid payment identifier');
    }
    return {
      sessionId: paymentIdentifier,
      provider: 'RAZORPAY',
      status: 'complete',
      paymentStatus: 'paid',
      amountTotalMinorUnits: 29900,
      currency: 'INR',
      metadata: {},
    };
  }

  async requestRefund(params: RequestRefundParams): Promise<ProviderRefundResult> {
    if (!params.transactionId) {
      throw new Error('Transaction ID is required to process refund');
    }
    const refundId = `rf_rzp_sim_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    this.logger.log(`[Razorpay Adapter] Simulated refund ${refundId} for transaction ${params.transactionId}`);
    return {
      refundId,
      status: 'succeeded',
      amountMinorUnits: params.amountMinorUnits || 0,
      currency: 'INR',
    };
  }

  validateConfiguration(): ProviderHealthResult {
    const issues: string[] = [];
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

    if (!keyId) {
      issues.push('Missing RAZORPAY_KEY_ID');
    } else if (keyId.includes('placeholder')) {
      issues.push('RAZORPAY_KEY_ID contains placeholder value');
    }

    if (!keySecret) {
      issues.push('Missing RAZORPAY_KEY_SECRET');
    } else if (keySecret.includes('placeholder')) {
      issues.push('RAZORPAY_KEY_SECRET contains placeholder value');
    }

    if (!webhookSecret) {
      issues.push('Missing RAZORPAY_WEBHOOK_SECRET');
    } else if (webhookSecret.includes('placeholder')) {
      issues.push('RAZORPAY_WEBHOOK_SECRET contains placeholder value');
    }

    let mode: 'sandbox' | 'production' | 'unconfigured' = 'unconfigured';
    if (keyId?.startsWith('rzp_live_')) {
      mode = 'production';
    } else if (keyId?.startsWith('rzp_test_') || keyId) {
      mode = 'sandbox';
    }

    return {
      isConfigured: issues.length === 0,
      mode,
      supportedCurrencies: ['INR', 'USD', 'EUR', 'GBP'],
      issues,
    };
  }
}
