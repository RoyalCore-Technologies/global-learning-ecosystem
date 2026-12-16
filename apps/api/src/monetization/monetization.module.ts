import { Module } from '@nestjs/common';
import { MonetizationController } from './monetization.controller.js';
import { MonetizationService } from './monetization.service.js';
import { CreatorLedgerService } from './creator-ledger.service.js';
import { WebhookInboxWorkerService } from './webhook-inbox-worker.service.js';
import { LedgerReconciliationService } from './ledger-reconciliation.service.js';
import { ManualAdjustmentService } from './manual-adjustment.service.js';
import { PayoutPolicyService } from './payouts/payout-policy.service.js';
import {
  RazorpayRouteStubPayoutProvider,
  StripeConnectStubPayoutProvider,
  UnconfiguredPayoutProvider,
} from './payouts/payout-provider.interface.js';
import { SimulatedTestPayoutProvider } from './payouts/simulated-payout.provider.js';
import { PayoutService } from './payouts/payout.service.js';
import { PaymentAdapterRegistry } from './adapters/payment-adapter.registry.js';
import { StripeProviderAdapter } from './adapters/stripe.adapter.js';
import { LemonSqueezyProviderAdapter } from './adapters/lemon-squeezy.adapter.js';
import { RazorpayProviderAdapter } from './adapters/razorpay.adapter.js';
import { DatabaseModule } from '../database/database.module.js';
import { CreatorEligibilityModule } from '../creator-eligibility/creator-eligibility.module.js';

@Module({
  imports: [DatabaseModule, CreatorEligibilityModule],
  controllers: [MonetizationController],
  providers: [
    MonetizationService,
    CreatorLedgerService,
    WebhookInboxWorkerService,
    LedgerReconciliationService,
    ManualAdjustmentService,
    PayoutPolicyService,
    UnconfiguredPayoutProvider,
    StripeConnectStubPayoutProvider,
    RazorpayRouteStubPayoutProvider,
    SimulatedTestPayoutProvider,
    PayoutService,
    PaymentAdapterRegistry,
    StripeProviderAdapter,
    LemonSqueezyProviderAdapter,
    RazorpayProviderAdapter,
  ],
  exports: [
    MonetizationService,
    CreatorLedgerService,
    WebhookInboxWorkerService,
    LedgerReconciliationService,
    ManualAdjustmentService,
    PayoutPolicyService,
    PayoutService,
    PaymentAdapterRegistry,
  ],
})
export class MonetizationModule {}
