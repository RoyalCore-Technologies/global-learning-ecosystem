import { Injectable } from '@nestjs/common';
import type {
  PayoutDispatchCommand,
  PayoutDispatchResult,
  PayoutOnboardingState,
  PayoutProviderCapabilities,
  PayoutProviderCode,
  PayoutProviderWebhookUpdate,
} from '@platform/types';

/**
 * Provider-independent payout adapter contract.
 * Real PSP payout execution remains locked in P2.4 until Stage 3 onboarding & underwriting.
 */
export interface PayoutProviderAdapter {
  readonly providerCode: PayoutProviderCode;
  getCapabilities(): PayoutProviderCapabilities;
  getOnboardingState(creatorId: string): Promise<PayoutOnboardingState>;
  initiatePayout(command: PayoutDispatchCommand): Promise<PayoutDispatchResult>;
  verifyPayoutWebhook(context: {
    providerEventId?: string;
    payload: Record<string, unknown>;
  }): PayoutProviderWebhookUpdate | null;
}

abstract class FailClosedStubPayoutProvider implements PayoutProviderAdapter {
  abstract readonly providerCode: PayoutProviderCode;
  protected abstract readonly supportedCurrencies: string[];

  getCapabilities(): PayoutProviderCapabilities {
    return {
      providerCode: this.providerCode,
      supportedCurrencies: this.supportedCurrencies,
      supportsScheduledPayout: false,
      requiresExternalOnboarding: true,
      isSimulationOnly: false,
      liveDisbursementEnabled: false,
    };
  }

  async getOnboardingState(creatorId: string): Promise<PayoutOnboardingState> {
    return {
      creatorId,
      providerCode: this.providerCode,
      onboardingStatus: 'NOT_STARTED',
      payoutsEnabled: false,
      isSimulation: false,
      requirementsPending: [
        'PSP_UNDERWRITING_REQUIRED',
        'LEGAL_TAX_COMPLIANCE_REQUIRED',
        'HOSTED_CONNECT_ONBOARDING_PENDING',
      ],
      externalAccountRef: null,
    };
  }

  async initiatePayout(command: PayoutDispatchCommand): Promise<PayoutDispatchResult> {
    return {
      accepted: false,
      providerCode: this.providerCode,
      providerPayoutReference: null,
      providerStatus: 'BLOCKED',
      isSimulation: false,
      moneyTransferred: false,
      failureCode: 'PAYOUT_PROVIDER_NOT_ONBOARDED',
      failureMessage: `Real payout disbursement via ${this.providerCode} is locked until PSP onboarding and compliance approvals are active.`,
      reconciliationReference: command.reconciliationReference,
    };
  }

  verifyPayoutWebhook(): PayoutProviderWebhookUpdate | null {
    return null;
  }
}

@Injectable()
export class UnconfiguredPayoutProvider extends FailClosedStubPayoutProvider {
  readonly providerCode: PayoutProviderCode = 'UNCONFIGURED';
  protected readonly supportedCurrencies = ['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD'];
}

@Injectable()
export class StripeConnectStubPayoutProvider extends FailClosedStubPayoutProvider {
  readonly providerCode: PayoutProviderCode = 'STRIPE_CONNECT_STUB';
  protected readonly supportedCurrencies = ['USD', 'EUR', 'GBP', 'CAD', 'AUD'];
}

@Injectable()
export class RazorpayRouteStubPayoutProvider extends FailClosedStubPayoutProvider {
  readonly providerCode: PayoutProviderCode = 'RAZORPAY_ROUTE_STUB';
  protected readonly supportedCurrencies = ['INR'];
}
