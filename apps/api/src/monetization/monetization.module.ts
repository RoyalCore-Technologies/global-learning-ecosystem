import { Module } from '@nestjs/common';
import { MonetizationController } from './monetization.controller.js';
import { MonetizationService } from './monetization.service.js';
import { PaymentAdapterRegistry } from './adapters/payment-adapter.registry.js';
import { StripeProviderAdapter } from './adapters/stripe.adapter.js';
import { LemonSqueezyProviderAdapter } from './adapters/lemon-squeezy.adapter.js';
import { RazorpayProviderAdapter } from './adapters/razorpay.adapter.js';
import { DatabaseModule } from '../database/database.module.js';

@Module({
  imports: [DatabaseModule],
  controllers: [MonetizationController],
  providers: [
    MonetizationService,
    PaymentAdapterRegistry,
    StripeProviderAdapter,
    LemonSqueezyProviderAdapter,
    RazorpayProviderAdapter,
  ],
  exports: [MonetizationService, PaymentAdapterRegistry],
})
export class MonetizationModule {}
