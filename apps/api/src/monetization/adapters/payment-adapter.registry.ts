import { Injectable, Logger } from '@nestjs/common';
import { PaymentProvider, ProviderHealthResult } from '@platform/types';
import { PaymentProviderAdapter } from './payment-provider.adapter.js';
import { StripeProviderAdapter } from './stripe.adapter.js';
import { LemonSqueezyProviderAdapter } from './lemon-squeezy.adapter.js';
import { RazorpayProviderAdapter } from './razorpay.adapter.js';

@Injectable()
export class PaymentAdapterRegistry {
  private readonly logger = new Logger(PaymentAdapterRegistry.name);
  private readonly adapters = new Map<PaymentProvider, PaymentProviderAdapter>();

  constructor(
    private readonly stripeAdapter: StripeProviderAdapter,
    private readonly lemonSqueezyAdapter: LemonSqueezyProviderAdapter,
    private readonly razorpayAdapter: RazorpayProviderAdapter
  ) {
    this.register(stripeAdapter);
    this.register(lemonSqueezyAdapter);
    this.register(razorpayAdapter);
  }

  register(adapter: PaymentProviderAdapter): void {
    this.adapters.set(adapter.provider, adapter);
    this.logger.log(`Registered payment provider adapter: ${adapter.provider}`);
  }

  /**
   * Returns list of currently active payment providers determined by ACTIVE_PAYMENT_PROVIDERS.
   * If ACTIVE_PAYMENT_PROVIDERS is unset:
   *   - In production: defaults to ['STRIPE'].
   *   - In development/test: defaults to all registered providers to maintain test coverage.
   */
  getActiveProviders(): PaymentProvider[] {
    const raw = process.env.ACTIVE_PAYMENT_PROVIDERS;
    if (raw && raw.trim() !== '') {
      return raw
        .split(',')
        .map((p) => p.trim().toUpperCase() as PaymentProvider)
        .filter((p) => this.adapters.has(p));
    }

    if (process.env.NODE_ENV === 'production') {
      return ['STRIPE'];
    }

    return Array.from(this.adapters.keys());
  }

  /**
   * Determines if a payment provider is active.
   */
  isProviderActive(provider: PaymentProvider): boolean {
    return this.getActiveProviders().includes(provider);
  }

  /**
   * Retrieves an adapter for the specified provider.
   * Enforces fail-closed protection against accidental activation of disabled providers
   * when ACTIVE_PAYMENT_PROVIDERS is explicitly defined.
   */
  getAdapter(
    provider: PaymentProvider,
    options?: { allowInactive?: boolean }
  ): PaymentProviderAdapter | undefined {
    const adapter = this.adapters.get(provider);
    if (!adapter) {
      return undefined;
    }

    // Fail closed if ACTIVE_PAYMENT_PROVIDERS is set and the provider is not active
    if (process.env.ACTIVE_PAYMENT_PROVIDERS && !options?.allowInactive) {
      if (!this.isProviderActive(provider)) {
        this.logger.warn(
          `Payment provider '${provider}' was requested but is not enabled in ACTIVE_PAYMENT_PROVIDERS.`
        );
        return undefined;
      }
    }

    return adapter;
  }

  /**
   * Returns all registered adapters regardless of active state.
   */
  getAllAdapters(): PaymentProviderAdapter[] {
    return Array.from(this.adapters.values());
  }

  /**
   * Runs configuration health checks across all registered adapters.
   */
  validateAllConfigurations(): Record<PaymentProvider, ProviderHealthResult> {
    const results: Partial<Record<PaymentProvider, ProviderHealthResult>> = {};
    for (const [provider, adapter] of this.adapters.entries()) {
      results[provider] = adapter.validateConfiguration();
    }
    return results as Record<PaymentProvider, ProviderHealthResult>;
  }
}
