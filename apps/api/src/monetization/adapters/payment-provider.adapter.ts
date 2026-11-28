import type {
  PaymentProvider,
  PaymentWebhookPayload,
  WebhookEventType,
  CheckoutSessionResponse,
  WebhookVerificationResult,
  WebhookIngestionResult,
  CreateCheckoutSessionParams,
  ProviderSessionDetails,
  RequestRefundParams,
  ProviderRefundResult,
  ProviderHealthResult,
} from '@platform/types';

export interface WebhookVerificationContext {
  rawBody: string | Buffer | Uint8Array;
  headers: Record<string, string | string[] | undefined>;
}

export {
  PaymentProvider,
  PaymentWebhookPayload,
  WebhookEventType,
  CheckoutSessionResponse,
  WebhookVerificationResult,
  WebhookIngestionResult,
  CreateCheckoutSessionParams,
  ProviderSessionDetails,
  RequestRefundParams,
  ProviderRefundResult,
  ProviderHealthResult,
};

export interface PaymentProviderAdapter {
  readonly provider: PaymentProvider;

  createCheckoutSession(params: CreateCheckoutSessionParams): Promise<CheckoutSessionResponse>;
  getCheckoutSession(sessionId: string): Promise<ProviderSessionDetails>;
  verifyPaymentStatus(paymentIdentifier: string): Promise<ProviderSessionDetails>;
  requestRefund(params: RequestRefundParams): Promise<ProviderRefundResult>;
  verifyWebhook(context: WebhookVerificationContext): Promise<WebhookVerificationResult>;
  normalizeWebhookEvent(rawEvent: unknown): PaymentWebhookPayload;
  validateConfiguration(): ProviderHealthResult;
}
