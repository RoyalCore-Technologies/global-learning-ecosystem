import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import type {
  PayoutDispatchCommand,
  PayoutDispatchResult,
  PayoutOnboardingState,
  PayoutProviderCapabilities,
  PayoutProviderCode,
  PayoutProviderWebhookUpdate,
} from '@platform/types';
import type { PayoutProviderAdapter } from './payout-provider.interface.js';

export const SIMULATION_DISCLAIMER =
  'SIMULATION ONLY — NO REAL FUNDS WERE TRANSFERRED AND NO REAL PROVIDER STATUS WAS MODIFIED.';

/**
 * Explicitly isolated test/demo payout simulator.
 * - Blocked unconditionally in NODE_ENV=production.
 * - Requires PAYOUT_SIMULATION_ENABLED=true AND executionMode='SIMULATION'.
 * - Never updates real onboarding tables, never writes real payout records, and always returns moneyTransferred: false.
 */
@Injectable()
export class SimulatedTestPayoutProvider implements PayoutProviderAdapter {
  readonly providerCode: PayoutProviderCode = 'SIMULATED_TEST_PAYOUT';

  isSimulationAllowed(): boolean {
    return (
      process.env.NODE_ENV !== 'production' &&
      process.env.PAYOUT_SIMULATION_ENABLED === 'true'
    );
  }

  assertSimulationAllowed(): void {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException(
        'Security Violation: Simulated payout provider cannot execute in production environment.'
      );
    }
    if (process.env.PAYOUT_SIMULATION_ENABLED !== 'true') {
      throw new ForbiddenException(
        'Simulated payout provider is disabled unless PAYOUT_SIMULATION_ENABLED=true in a non-production environment.'
      );
    }
  }

  getCapabilities(): PayoutProviderCapabilities {
    return {
      providerCode: this.providerCode,
      supportedCurrencies: ['USD', 'EUR', 'GBP', 'INR', 'JPY'],
      supportsScheduledPayout: false,
      requiresExternalOnboarding: false,
      isSimulationOnly: true,
      liveDisbursementEnabled: false,
    };
  }

  async getOnboardingState(creatorId: string): Promise<PayoutOnboardingState> {
    // Always reports real payouts_enabled: false so no real eligibility check treats simulation as onboarded.
    return {
      creatorId,
      providerCode: this.providerCode,
      onboardingStatus: 'NOT_STARTED',
      payoutsEnabled: false,
      isSimulation: true,
      requirementsPending: ['SIMULATION_ISOLATED_NON_PRODUCTION_ONLY'],
      externalAccountRef: null,
    };
  }

  async initiatePayout(command: PayoutDispatchCommand): Promise<PayoutDispatchResult> {
    this.assertSimulationAllowed();

    if (!command.isSimulation || command.executionMode !== 'SIMULATION') {
      throw new ForbiddenException(
        'Security Violation: Production payout command rejected by isolated simulation provider.'
      );
    }

    if (!Number.isInteger(command.amountMinorUnits) || command.amountMinorUnits <= 0) {
      throw new BadRequestException('Simulated payout amount must be a positive integer.');
    }

    const simulatedOutcome = command.simulatedOutcome || 'SUCCEED';
    const simRef = `sim_payout_${command.payoutRequestId}_${command.idempotencyKey.slice(0, 12)}`;

    if (simulatedOutcome === 'FAIL') {
      return {
        accepted: false,
        providerCode: this.providerCode,
        providerPayoutReference: simRef,
        providerStatus: 'FAILED',
        isSimulation: true,
        moneyTransferred: false,
        simulationNotice: SIMULATION_DISCLAIMER,
        failureCode: 'SIMULATED_GATEWAY_REJECTION',
        failureMessage: `[SIMULATION] Simulated payout rejection requested for testing (${command.currency} ${command.amountMinorUnits}).`,
        reconciliationReference: command.reconciliationReference,
      };
    }

    return {
      accepted: true,
      providerCode: this.providerCode,
      providerPayoutReference: simRef,
      providerStatus: simulatedOutcome === 'PENDING' ? 'PENDING' : 'COMPLETED',
      isSimulation: true,
      moneyTransferred: false,
      simulationNotice: SIMULATION_DISCLAIMER,
      reconciliationReference: command.reconciliationReference,
    };
  }

  verifyPayoutWebhook(context: {
    providerEventId?: string;
    payload: Record<string, unknown>;
  }): PayoutProviderWebhookUpdate | null {
    this.assertSimulationAllowed();
    const ref = context.payload?.provider_payout_reference;
    const outcome = context.payload?.outcome;
    if (typeof ref !== 'string' || (outcome !== 'COMPLETED' && outcome !== 'FAILED')) {
      return null;
    }
    return {
      providerCode: this.providerCode,
      providerEventId: context.providerEventId || `sim_evt_${ref}`,
      providerPayoutReference: ref,
      outcome,
      failureCode:
        typeof context.payload?.failure_code === 'string'
          ? context.payload.failure_code
          : undefined,
      failureMessage: SIMULATION_DISCLAIMER,
      isSimulation: true,
    };
  }
}
