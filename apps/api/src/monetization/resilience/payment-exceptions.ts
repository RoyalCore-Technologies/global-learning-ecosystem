import { PaymentProvider } from '@platform/types';

export type PaymentErrorCode =
  | 'GATEWAY_ERROR'
  | 'AUTHENTICATION_FAILED'
  | 'VALIDATION_ERROR'
  | 'RATE_LIMIT_EXCEEDED'
  | 'NETWORK_TIMEOUT'
  | 'NETWORK_ERROR'
  | 'PROVIDER_UNAVAILABLE'
  | 'CARD_DECLINED'
  | 'INVALID_WEBHOOK_SIGNATURE'
  | 'IDEMPOTENCY_CONFLICT'
  | 'REFUND_FAILED';

const SENSITIVE_KEY_PATTERNS = [
  /secret/i,
  /key/i,
  /token/i,
  /auth/i,
  /authorization/i,
  /card/i,
  /pan/i,
  /cvv/i,
  /cvc/i,
  /password/i,
  /cookie/i,
  /signature/i,
  /bearer/i,
];

const CARD_NUMBER_REGEX = /\b(?:\d[ -]*?){13,19}\b/g;

/**
 * Sanitizes an object to recursively redact sensitive credentials, card numbers, and tokens.
 */
export function sanitizeSensitiveData<T>(input: T): T {
  if (input === null || input === undefined) {
    return input;
  }

  if (typeof input === 'string') {
    return input.replace(CARD_NUMBER_REGEX, '[REDACTED_CARD_NUMBER]') as unknown as T;
  }

  if (Array.isArray(input)) {
    return input.map((item) => sanitizeSensitiveData(item)) as unknown as T;
  }

  if (typeof input === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(input)) {
      if (SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(key))) {
        cleaned[key] = '[REDACTED]';
      } else {
        cleaned[key] = sanitizeSensitiveData(value);
      }
    }
    return cleaned as T;
  }

  return input;
}

export interface PaymentExceptionOptions {
  code?: PaymentErrorCode;
  provider?: PaymentProvider;
  status?: number;
  isRetryable?: boolean;
  retryAfterMs?: number;
  operation?: string;
  details?: Record<string, unknown>;
  cause?: unknown;
}

/**
 * Base normalized gateway exception for all monetization and payment provider operations.
 * Enforces sensitive data redaction and standardized retryability metadata.
 */
export class PaymentGatewayException extends Error {
  readonly code: PaymentErrorCode;
  readonly provider?: PaymentProvider;
  readonly status: number;
  readonly isRetryable: boolean;
  readonly retryAfterMs?: number;
  readonly operation?: string;
  readonly details?: Record<string, unknown>;

  constructor(message: string, options: PaymentExceptionOptions = {}) {
    const sanitizedMsg = sanitizeSensitiveData(message);
    super(sanitizedMsg);
    this.name = 'PaymentGatewayException';
    this.code = options.code || 'GATEWAY_ERROR';
    this.provider = options.provider;
    this.status = options.status || 500;
    this.isRetryable = options.isRetryable ?? false;
    this.retryAfterMs = options.retryAfterMs;
    this.operation = options.operation;
    this.details = options.details ? sanitizeSensitiveData(options.details) : undefined;

    if (options.cause) {
      this.cause = options.cause;
    }

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Thrown when gateway authentication or API credentials fail.
 * Permanent failure (never retryable automatically).
 */
export class PaymentAuthenticationException extends PaymentGatewayException {
  constructor(message: string, options: Omit<PaymentExceptionOptions, 'code' | 'isRetryable' | 'status'> = {}) {
    super(message, {
      ...options,
      code: 'AUTHENTICATION_FAILED',
      status: 401,
      isRetryable: false,
    });
    this.name = 'PaymentAuthenticationException';
  }
}

/**
 * Thrown when checkout, payment, or refund parameters fail schema or business validation.
 * Permanent failure (never retryable automatically).
 */
export class PaymentValidationException extends PaymentGatewayException {
  constructor(message: string, options: Omit<PaymentExceptionOptions, 'code' | 'isRetryable' | 'status'> = {}) {
    super(message, {
      ...options,
      code: 'VALIDATION_ERROR',
      status: 400,
      isRetryable: false,
    });
    this.name = 'PaymentValidationException';
  }
}

/**
 * Thrown when gateway rate limits (HTTP 429) are encountered.
 * Transient failure (retryable with backoff or Retry-After).
 */
export class PaymentRateLimitException extends PaymentGatewayException {
  constructor(message: string, options: Omit<PaymentExceptionOptions, 'code' | 'isRetryable' | 'status'> = {}) {
    super(message, {
      ...options,
      code: 'RATE_LIMIT_EXCEEDED',
      status: 429,
      isRetryable: true,
    });
    this.name = 'PaymentRateLimitException';
  }
}

export type TimeoutPhase = 'connect' | 'response' | 'total';

/**
 * Thrown when a gateway network request times out.
 * Transient failure (retryable with idempotency key).
 */
export class PaymentTimeoutException extends PaymentGatewayException {
  readonly timeoutPhase: TimeoutPhase;
  readonly timeoutMs: number;

  constructor(
    message: string,
    options: Omit<PaymentExceptionOptions, 'code' | 'isRetryable' | 'status'> & {
      timeoutPhase?: TimeoutPhase;
      timeoutMs: number;
    }
  ) {
    super(message, {
      ...options,
      code: 'NETWORK_TIMEOUT',
      status: 504,
      isRetryable: true,
    });
    this.name = 'PaymentTimeoutException';
    this.timeoutPhase = options.timeoutPhase || 'response';
    this.timeoutMs = options.timeoutMs;
  }
}

/**
 * Thrown on low-level socket, DNS, TLS, or network disconnect failures.
 * Transient failure (retryable with backoff).
 */
export class PaymentNetworkException extends PaymentGatewayException {
  constructor(message: string, options: Omit<PaymentExceptionOptions, 'code' | 'isRetryable' | 'status'> = {}) {
    super(message, {
      ...options,
      code: 'NETWORK_ERROR',
      status: 502,
      isRetryable: true,
    });
    this.name = 'PaymentNetworkException';
  }
}

/**
 * Thrown when the provider returns HTTP 503 or announces service downtime.
 * Transient failure (retryable).
 */
export class PaymentProviderUnavailableException extends PaymentGatewayException {
  constructor(message: string, options: Omit<PaymentExceptionOptions, 'code' | 'isRetryable' | 'status'> = {}) {
    super(message, {
      ...options,
      code: 'PROVIDER_UNAVAILABLE',
      status: 503,
      isRetryable: true,
    });
    this.name = 'PaymentProviderUnavailableException';
  }
}

/**
 * Thrown when a payment method or card is declined by the gateway or issuing bank.
 * Permanent failure (requires user to supply alternate payment method).
 */
export class PaymentCardDeclinedException extends PaymentGatewayException {
  readonly declineCode?: string;

  constructor(
    message: string,
    options: Omit<PaymentExceptionOptions, 'code' | 'isRetryable' | 'status'> & {
      declineCode?: string;
    } = {}
  ) {
    super(message, {
      ...options,
      code: 'CARD_DECLINED',
      status: 402,
      isRetryable: false,
    });
    this.name = 'PaymentCardDeclinedException';
    this.declineCode = options.declineCode;
  }
}

/**
 * Thrown when webhook signature verification fails.
 * Permanent failure (potential tampering or secret mismatch).
 */
export class PaymentWebhookSignatureException extends PaymentGatewayException {
  constructor(message: string, options: Omit<PaymentExceptionOptions, 'code' | 'isRetryable' | 'status'> = {}) {
    super(message, {
      ...options,
      code: 'INVALID_WEBHOOK_SIGNATURE',
      status: 401,
      isRetryable: false,
    });
    this.name = 'PaymentWebhookSignatureException';
  }
}
