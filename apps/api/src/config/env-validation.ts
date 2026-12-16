/**
 * Validates critical infrastructure configuration on production application startup.
 * Prevents unconfigured or insecure containers from serving requests.
 */
export function validateProductionEnvironment(): void {
  if (process.env.NODE_ENV === 'production') {
    const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!supabaseUrl || supabaseUrl.includes('placeholder')) {
      throw new Error(
        'FATAL CONFIGURATION ERROR: SUPABASE_URL must be configured in production.'
      );
    }
    try {
      const parsed = new URL(supabaseUrl);
      if (parsed.protocol !== 'https:') {
        throw new Error('FATAL CONFIGURATION ERROR: SUPABASE_URL must use HTTPS protocol in production.');
      }
    } catch (err: any) {
      throw new Error(`FATAL CONFIGURATION ERROR: Invalid SUPABASE_URL format: ${err.message}`);
    }
  }
}

export interface PaymentEnvironmentValidationResult {
  isValid: boolean;
  activeProviders: string[];
  paymentMode: 'sandbox' | 'mock' | 'production';
  nodeEnv: string;
  errors: string[];
  warnings: string[];
}

const SUPPORTED_PROVIDERS = ['STRIPE', 'LEMON_SQUEEZY', 'RAZORPAY'] as const;

const PLACEHOLDER_PATTERNS = [
  /placeholder/i,
  /your[-_]secret/i,
  /your[-_]key/i,
  /your[-_]api[-_]key/i,
  /change[-_]me/i,
  /test[-_]secret/i,
];

function isPlaceholder(value: string | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  if (trimmed.length < 5) return true;
  return PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(trimmed));
}

/**
 * Validates payment gateway environment variables dynamically based on ACTIVE_PAYMENT_PROVIDERS.
 * 
 * Rules:
 * 1. Validates only explicitly enabled payment providers.
 * 2. In production, fails closed immediately when an enabled provider has missing, invalid, or placeholder credentials.
 * 3. Prohibits test keys (sk_test_*, rzp_test_*) and mock mode in production.
 * 4. In development and test environments, permits sandbox credentials.
 * 5. Strictly protects credentials: never logs or exposes secret values.
 * 6. Returns non-sensitive, actionable error messages.
 */
export function validatePaymentEnvironment(
  env: Record<string, string | undefined> = process.env,
  options: { throwOnError?: boolean } = { throwOnError: true }
): PaymentEnvironmentValidationResult {
  const nodeEnv = env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';
  const paymentMode = (env.PAYMENT_MODE || (isProduction ? 'production' : 'sandbox')) as
    | 'sandbox'
    | 'mock'
    | 'production';

  const errors: string[] = [];
  const warnings: string[] = [];

  // Parse active providers
  const rawActive = env.ACTIVE_PAYMENT_PROVIDERS ?? (isProduction ? 'STRIPE' : 'STRIPE');
  const activeProviders = rawActive
    .split(',')
    .map((p) => p.trim().toUpperCase())
    .filter(Boolean);

  if (activeProviders.length === 0) {
    errors.push('FATAL CONFIGURATION ERROR: At least one active provider must be specified in ACTIVE_PAYMENT_PROVIDERS.');
  }

  for (const provider of activeProviders) {
    if (!SUPPORTED_PROVIDERS.includes(provider as any)) {
      errors.push(`FATAL CONFIGURATION ERROR: Unsupported payment provider '${provider}' configured in ACTIVE_PAYMENT_PROVIDERS.`);
    }
  }

  // Production-specific strict security assertions
  if (isProduction) {
    if (paymentMode === 'mock') {
      errors.push('FATAL CONFIGURATION ERROR: PAYMENT_MODE=mock is strictly prohibited in production.');
    }

    if (paymentMode === 'production') {
      for (const provider of activeProviders) {
      if (provider === 'STRIPE') {
        const secretKey = env.STRIPE_SECRET_KEY;
        const webhookSecret = env.STRIPE_WEBHOOK_SECRET;

        if (!secretKey) {
          errors.push('FATAL CONFIGURATION ERROR: Production STRIPE_SECRET_KEY is required when STRIPE is active.');
        } else if (secretKey.startsWith('sk_test_')) {
          errors.push('FATAL CONFIGURATION ERROR: Production STRIPE_SECRET_KEY cannot use test keys (sk_test_*) in production.');
        } else if (isPlaceholder(secretKey) || secretKey.length < 20) {
          errors.push('FATAL CONFIGURATION ERROR: Production STRIPE_SECRET_KEY cannot use placeholder credentials.');
        }

        if (!webhookSecret) {
          errors.push('FATAL CONFIGURATION ERROR: Production STRIPE_WEBHOOK_SECRET is required when STRIPE is active.');
        } else if (webhookSecret.startsWith('whsec_mock') || isPlaceholder(webhookSecret)) {
          errors.push('FATAL CONFIGURATION ERROR: Production STRIPE_WEBHOOK_SECRET cannot use placeholder credentials.');
        }
      }

      if (provider === 'LEMON_SQUEEZY') {
        const apiKey = env.LEMON_SQUEEZY_API_KEY;
        const webhookSecret = env.LEMON_SQUEEZY_WEBHOOK_SECRET;

        if (!apiKey || isPlaceholder(apiKey)) {
          errors.push('FATAL CONFIGURATION ERROR: Valid production Lemon Squeezy API key (LEMON_SQUEEZY_API_KEY) is required when LEMON_SQUEEZY is active.');
        }

        if (!webhookSecret || isPlaceholder(webhookSecret)) {
          errors.push('FATAL CONFIGURATION ERROR: Valid production Lemon Squeezy webhook secret (LEMON_SQUEEZY_WEBHOOK_SECRET) is required when LEMON_SQUEEZY is active.');
        }
      }

      if (provider === 'RAZORPAY') {
        const keyId = env.RAZORPAY_KEY_ID;
        const keySecret = env.RAZORPAY_KEY_SECRET;
        const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET;

        if (!keyId || isPlaceholder(keyId)) {
          errors.push('FATAL CONFIGURATION ERROR: Valid production Razorpay Key ID (RAZORPAY_KEY_ID) is required when RAZORPAY is active.');
        } else if (keyId.startsWith('rzp_test_')) {
          errors.push('FATAL CONFIGURATION ERROR: Production RAZORPAY_KEY_ID cannot use test keys (rzp_test_*) in production.');
        }

        if (!keySecret || isPlaceholder(keySecret)) {
          errors.push('FATAL CONFIGURATION ERROR: Valid production Razorpay Key Secret (RAZORPAY_KEY_SECRET) is required when RAZORPAY is active.');
        }

        if (!webhookSecret || isPlaceholder(webhookSecret)) {
          errors.push('FATAL CONFIGURATION ERROR: Valid production Razorpay webhook secret (RAZORPAY_WEBHOOK_SECRET) is required when RAZORPAY is active.');
        }
      }
    }
    }
  } else {
    // Development / Test environment validation
    if (paymentMode === 'sandbox') {
      for (const provider of activeProviders) {
        if (provider === 'STRIPE') {
          if (env.STRIPE_SECRET_KEY?.startsWith('sk_live_')) {
            warnings.push('WARNING: STRIPE_SECRET_KEY appears to be a live production key in non-production mode.');
          }
          if (!env.STRIPE_WEBHOOK_SECRET) {
            warnings.push('NOTICE: STRIPE_WEBHOOK_SECRET is not configured for local development webhook verification.');
          }
        }
        if (provider === 'LEMON_SQUEEZY') {
          if (!env.LEMON_SQUEEZY_WEBHOOK_SECRET) {
            warnings.push('NOTICE: LEMON_SQUEEZY_WEBHOOK_SECRET is not configured for local development webhook verification.');
          }
        }
        if (provider === 'RAZORPAY') {
          if (env.RAZORPAY_KEY_ID?.startsWith('rzp_live_')) {
            warnings.push('WARNING: RAZORPAY_KEY_ID appears to be a live production key in non-production mode.');
          }
          if (!env.RAZORPAY_WEBHOOK_SECRET) {
            warnings.push('NOTICE: RAZORPAY_WEBHOOK_SECRET is not configured for local development webhook verification.');
          }
        }
      }
    }
  }

  const isValid = errors.length === 0;

  if (!isValid && options.throwOnError !== false) {
    throw new Error(errors.join('\n'));
  }

  return {
    isValid,
    activeProviders,
    paymentMode,
    nodeEnv,
    errors,
    warnings,
  };
}

export interface RedisEnvironmentValidationResult {
  isValid: boolean;
  mode: 'upstash-rest' | 'memory';
  failClosed: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Validates Redis / Upstash distributed rate-limiting configuration without exposing secrets.
 */
export function validateRedisEnvironment(
  env: Record<string, string | undefined> = process.env,
  options: { throwOnError?: boolean } = { throwOnError: true }
): RedisEnvironmentValidationResult {
  const nodeEnv = env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';
  const redisRequired = env.REDIS_REQUIRED === 'true';
  const failClosed =
    env.RATE_LIMIT_FAIL_CLOSED === 'true' ||
    (isProduction && env.RATE_LIMIT_FAIL_CLOSED !== 'false');

  const restUrl = env.UPSTASH_REDIS_REST_URL?.trim();
  const restToken = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  const errors: string[] = [];
  const warnings: string[] = [];

  if (Boolean(restUrl) !== Boolean(restToken)) {
    errors.push(
      'FATAL CONFIGURATION ERROR: UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must be paired.'
    );
  }

  let mode: 'upstash-rest' | 'memory' = 'memory';

  if (restUrl && restToken) {
    if (isPlaceholder(restUrl) || isPlaceholder(restToken)) {
      if (isProduction || redisRequired) {
        errors.push(
          'FATAL CONFIGURATION ERROR: Placeholder Upstash Redis credentials are not permitted.'
        );
      } else {
        warnings.push('NOTICE: Placeholder Upstash Redis credentials detected; using in-memory throttling.');
      }
    } else {
      try {
        const parsed = new URL(restUrl);
        if (isProduction && parsed.protocol !== 'https:') {
          errors.push(
            'FATAL CONFIGURATION ERROR: UPSTASH_REDIS_REST_URL must use HTTPS in production.'
          );
        } else {
          mode = 'upstash-rest';
        }
      } catch {
        errors.push('FATAL CONFIGURATION ERROR: Invalid UPSTASH_REDIS_REST_URL format.');
      }
    }
  } else if (redisRequired) {
    errors.push(
      'FATAL CONFIGURATION ERROR: REDIS_REQUIRED=true requires valid UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.'
    );
  } else if (isProduction) {
    warnings.push(
      'WARNING: Running production API without distributed Redis throttling (single-instance memory mode).'
    );
  }

  const isValid = errors.length === 0;
  if (!isValid && options.throwOnError !== false) {
    throw new Error(errors.join('\n'));
  }

  return {
    isValid,
    mode,
    failClosed,
    errors,
    warnings,
  };
}
