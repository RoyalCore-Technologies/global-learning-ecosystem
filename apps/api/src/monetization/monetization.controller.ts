import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Req,
  Headers,
  HttpCode,
  HttpStatus,
  UseGuards,
  BadRequestException,
  ForbiddenException,
  Optional,
  Inject,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiBody } from '@nestjs/swagger';
import type { Request } from 'express';
import { PaymentProvider, CheckoutSessionRequest } from '@platform/types';
import { MonetizationService } from './monetization.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { AdminGuard } from '../moderation/guards/admin.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/jwt.strategy.js';
import { AUTHORIZED_COURSE_CREATOR_ROLES } from '../courses/guards/instructor.guard.js';
import { CreatorEligibilityService } from '../creator-eligibility/creator-eligibility.service.js';
import { WebhookInboxWorkerService } from './webhook-inbox-worker.service.js';
import { LedgerReconciliationService } from './ledger-reconciliation.service.js';
import { ManualAdjustmentService } from './manual-adjustment.service.js';
import {
  CreateManualAdjustmentDto,
  ReviewManualAdjustmentDto,
} from './dto/manual-adjustment.dto.js';
import {
  CreatePayoutDraftDto,
  PayoutTransitionNoteDto,
  RunPayoutSimulationDto,
} from './payouts/payout.dto.js';
import { PayoutService } from './payouts/payout.service.js';

@ApiTags('Monetization & Webhooks')
@Controller('monetization')
export class MonetizationController {
  constructor(
    @Inject(MonetizationService) private readonly monetizationService: MonetizationService,
    @Optional() @Inject(CreatorEligibilityService) private readonly creatorEligibilityService?: CreatorEligibilityService,
    @Optional() @Inject(WebhookInboxWorkerService) private readonly webhookWorkerService?: WebhookInboxWorkerService,
    @Optional() @Inject(LedgerReconciliationService) private readonly reconciliationService?: LedgerReconciliationService,
    @Optional() @Inject(ManualAdjustmentService) private readonly manualAdjustmentService?: ManualAdjustmentService,
    @Optional() @Inject(PayoutService) private readonly payoutService?: PayoutService
  ) {}

  @Post('webhooks/:provider')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Provider-independent payment and subscription webhook ingestion endpoint',
    description:
      'Receives, cryptographically verifies, and durably ingests webhooks into the payment inbox. Guarantees idempotency and defers processing to asynchronous workers.',
  })
  @ApiParam({
    name: 'provider',
    enum: ['stripe', 'lemon-squeezy', 'razorpay'],
    description: 'Target payment provider slug',
  })
  @ApiResponse({ status: 200, description: 'Webhook received, verified, and durably ingested into inbox' })
  @ApiResponse({ status: 400, description: 'Invalid signature, missing raw body, or unsupported provider' })
  @ApiResponse({ status: 500, description: 'Database persistence failure (gateway will retry)' })
  async handleProviderWebhook(
    @Param('provider') providerSlug: string,
    @Req() req: Request,
    @Headers() headers: Record<string, string | string[] | undefined>
  ) {
    const normalizedProvider = this.resolveProvider(providerSlug);

    // Require byte-accurate raw request body for HMAC verification; reject missing, empty or uncaptured raw bodies
    const rawBody = (req as any).rawBody;
    if (
      !rawBody ||
      (typeof rawBody === 'string' && rawBody.trim().length === 0) ||
      (Buffer.isBuffer(rawBody) && rawBody.length === 0)
    ) {
      throw new BadRequestException('Missing raw webhook request body');
    }

    const result = await this.monetizationService.ingestWebhook(normalizedProvider, {
      rawBody,
      headers,
    });

    return {
      received: true,
      ...result,
    };
  }

  @Get('entitlements/me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Retrieve authoritative subscription tier and active entitlements for current user',
  })
  @ApiResponse({ status: 200, description: 'User entitlements retrieved successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getMyEntitlements(@CurrentUser() user: AuthenticatedUser) {
    const entitlement = await this.monetizationService.getUserEntitlement(user.id);
    return {
      success: true,
      data: entitlement,
    };
  }

  @Post('checkout/session')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Create a provider-hosted checkout session for subscription tier or premium course purchase',
  })
  @ApiResponse({ status: 201, description: 'Checkout session created successfully' })
  @ApiResponse({ status: 400, description: 'Invalid tier, course_id, or open-redirect URL' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async createCheckoutSession(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CheckoutSessionRequest
  ) {
    const session = await this.monetizationService.createCheckoutSession(user.id, body);
    return {
      success: true,
      data: session,
    };
  }

  @Get('creator/earnings')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Retrieve authoritative creator earnings summary and payout metrics',
  })
  @ApiResponse({ status: 200, description: 'Creator earnings retrieved successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden: User lacks verified creator credentials' })
  async getMyCreatorEarnings(@CurrentUser() user: AuthenticatedUser) {
    if (!user || !AUTHORIZED_COURSE_CREATOR_ROLES.includes(user.role)) {
      throw new ForbiddenException(
        'Access Denied: Financial and earnings analytics require verified EDUCATOR, CREATOR, RESEARCHER, or ADMIN credentials.'
      );
    }

    if (this.creatorEligibilityService) {
      await this.creatorEligibilityService.assertCanAccessMonetization(user.id);
    }

    const earnings = await this.monetizationService.getCreatorEarningsSummary(user.id);
    return {
      success: true,
      data: earnings,
    };
  }

  @Get('admin/creators/:creatorId/earnings')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Inspect creator multi-currency ledger earnings (Active Admin only)',
  })
  @ApiResponse({ status: 200, description: 'Creator earnings retrieved successfully' })
  @ApiResponse({ status: 403, description: 'Forbidden: Active platform administrator required' })
  async getCreatorEarningsForAdmin(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('creatorId') creatorId: string
  ) {
    if (!this.creatorEligibilityService) {
      throw new ForbiddenException('Active DB administrator authority service required.');
    }
    await this.creatorEligibilityService.assertIsActiveAdmin(admin.id);

    const earnings = await this.monetizationService.getCreatorEarningsSummary(creatorId);
    return {
      success: true,
      data: earnings,
    };
  }

  @Post('admin/webhooks/worker/run')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Trigger one bounded asynchronous webhook inbox consumer pass (Admin only)' })
  async runWebhookWorkerPass(@CurrentUser() admin: AuthenticatedUser) {
    if (!this.creatorEligibilityService || !this.webhookWorkerService) {
      throw new ForbiddenException('Webhook worker service unavailable.');
    }
    await this.creatorEligibilityService.assertIsActiveAdmin(admin.id);
    const data = await this.webhookWorkerService.processPendingBatch();
    return { success: true, data };
  }

  @Post('admin/webhooks/:inboxId/requeue')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Requeue a DEAD_LETTER or FAILED webhook event for retry (Admin only)' })
  async requeueDeadLetterWebhook(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('inboxId') inboxId: string
  ) {
    if (!this.webhookWorkerService) {
      throw new ForbiddenException('Webhook worker service unavailable.');
    }
    const data = await this.webhookWorkerService.requeueDeadLetterEvent(admin.id, inboxId);
    return { success: true, data };
  }

  @Get('admin/reconciliation')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Run non-destructive transaction-to-ledger reconciliation audit (Admin only)' })
  async runLedgerReconciliation(
    @CurrentUser() admin: AuthenticatedUser,
    @Query('creator_id') creatorId?: string
  ) {
    if (!this.creatorEligibilityService || !this.reconciliationService) {
      throw new ForbiddenException('Ledger reconciliation service unavailable.');
    }
    await this.creatorEligibilityService.assertIsActiveAdmin(admin.id);
    const data = await this.reconciliationService.reconcileCreatorLedger({
      creatorId: creatorId || undefined,
      actorAdminId: admin.id,
    });
    return { success: true, data };
  }

  @Get('admin/adjustments')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'List dual-control creator ledger manual adjustment requests (Admin only)' })
  async listManualAdjustments(
    @CurrentUser() admin: AuthenticatedUser,
    @Query('creator_id') creatorId?: string,
    @Query('status') status?: string
  ) {
    if (!this.manualAdjustmentService) {
      throw new ForbiddenException('Manual adjustment service unavailable.');
    }
    const data = await this.manualAdjustmentService.listAdjustments(admin.id, {
      creatorId: creatorId || undefined,
      status: status || undefined,
    });
    return { success: true, data };
  }

  @Post('admin/adjustments')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Request an append-only MANUAL_ADJUSTMENT ledger entry pending second admin approval' })
  async requestManualAdjustment(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: CreateManualAdjustmentDto
  ) {
    if (!this.manualAdjustmentService) {
      throw new ForbiddenException('Manual adjustment service unavailable.');
    }
    const data = await this.manualAdjustmentService.requestAdjustment(admin.id, dto);
    return { success: true, data };
  }

  @Post('admin/adjustments/:id/approve')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Approve and atomically post a PENDING_APPROVAL adjustment (Dual-Admin Required)' })
  async approveManualAdjustment(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id') requestId: string,
    @Body() dto: ReviewManualAdjustmentDto
  ) {
    if (!this.manualAdjustmentService) {
      throw new ForbiddenException('Manual adjustment service unavailable.');
    }
    const data = await this.manualAdjustmentService.approveAdjustment(admin.id, requestId, dto);
    return { success: true, data };
  }

  @Post('admin/adjustments/:id/reject')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Reject a PENDING_APPROVAL adjustment request (Dual-Admin Required)' })
  async rejectManualAdjustment(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id') requestId: string,
    @Body() dto: ReviewManualAdjustmentDto
  ) {
    if (!this.manualAdjustmentService) {
      throw new ForbiddenException('Manual adjustment service unavailable.');
    }
    const data = await this.manualAdjustmentService.rejectAdjustment(admin.id, requestId, dto);
    return { success: true, data };
  }

  @Post('creator/payouts/request')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({
    summary: 'Request a creator payout disbursement (strictly gated on creator and PSP eligibility)',
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden: Creator or payout provider not eligible' })
  async requestCreatorPayout(@CurrentUser() user: AuthenticatedUser) {
    if (!user || !AUTHORIZED_COURSE_CREATOR_ROLES.includes(user.role)) {
      throw new ForbiddenException(
        'Access Denied: Creator payout requests require verified adult creator credentials.'
      );
    }

    if (!this.creatorEligibilityService) {
      throw new ForbiddenException({
        code: 'CREATOR_PAYOUT_INELIGIBLE',
        message: 'Payouts are not enabled until creator eligibility and payment-provider onboarding are active.',
      });
    }

    await this.creatorEligibilityService.assertCanReceivePayouts(user.id);

    throw new ForbiddenException({
      code: 'CREATOR_PAYOUT_INELIGIBLE',
      message: 'Live payout disbursements are not enabled until payment-provider onboarding is completed.',
    });
  }

  @Get('creator/payouts/eligibility')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Assess creator payout eligibility, settled available balance, and policy limits' })
  async getMyPayoutEligibility(
    @CurrentUser() user: AuthenticatedUser,
    @Query('currency') currency?: string,
    @Query('amount_minor_units') rawAmount?: string
  ) {
    if (!this.payoutService) {
      throw new ForbiddenException('Payout service unavailable.');
    }
    let parsedAmount: number | undefined = undefined;
    if (rawAmount !== undefined && rawAmount !== '') {
      if (!/^\d+$/.test(rawAmount.trim())) {
        throw new BadRequestException('amount_minor_units must be a positive integer.');
      }
      parsedAmount = Number(rawAmount.trim());
    }
    const data = await this.payoutService.assessEligibility(user.id, {
      currency,
      amountMinorUnits: parsedAmount,
    });
    return { success: true, data };
  }

  @Get('creator/payouts')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'List authenticated creator payout requests and immutable transition history' })
  async listMyPayoutRequests(@CurrentUser() user: AuthenticatedUser) {
    if (!this.payoutService) {
      throw new ForbiddenException('Payout service unavailable.');
    }
    const data = await this.payoutService.listCreatorRequests(user.id);
    return { success: true, data };
  }

  @Post('creator/payouts/draft')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Create an idempotent payout request DRAFT or INELIGIBLE snapshot (never transfers funds)' })
  async createPayoutDraft(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePayoutDraftDto
  ) {
    if (!this.payoutService) {
      throw new ForbiddenException('Payout service unavailable.');
    }
    const data = await this.payoutService.createDraftRequest(user.id, dto);
    return { success: true, data };
  }

  @Post('creator/payouts/:id/submit')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Submit a DRAFT payout request to PENDING_REVIEW with atomic ledger reservation' })
  async submitPayoutRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') requestId: string
  ) {
    if (!this.payoutService) {
      throw new ForbiddenException('Payout service unavailable.');
    }
    const data = await this.payoutService.submitForReview(user.id, requestId);
    return { success: true, data };
  }

  @Post('creator/payouts/:id/cancel')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Cancel an unfinalized creator payout request and release any reserved balance' })
  async cancelMyPayoutRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') requestId: string,
    @Body() dto: PayoutTransitionNoteDto
  ) {
    if (!this.payoutService) {
      throw new ForbiddenException('Payout service unavailable.');
    }
    const data = await this.payoutService.cancelRequest(user.id, requestId, {
      asAdmin: false,
      reason: dto?.reason,
    });
    return { success: true, data };
  }

  @Get('admin/payouts')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'List creator payout requests for treasury review (Active Admin only)' })
  async listPayoutRequestsForAdmin(
    @CurrentUser() admin: AuthenticatedUser,
    @Query('creator_id') creatorId?: string,
    @Query('status') status?: string,
    @Query('include_simulations') includeSimulations?: string
  ) {
    if (!this.payoutService) {
      throw new ForbiddenException('Payout service unavailable.');
    }
    const data = await this.payoutService.listAllRequestsForAdmin(admin.id, {
      creatorId: creatorId || undefined,
      status: status || undefined,
      includeSimulations: includeSimulations === 'false' ? false : undefined,
    });
    return { success: true, data };
  }

  @Post('admin/payouts/:id/approve')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Approve a PENDING_REVIEW payout request (distinct Active Admin required)' })
  async approvePayoutRequest(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id') requestId: string,
    @Body() dto: PayoutTransitionNoteDto
  ) {
    if (!this.payoutService) {
      throw new ForbiddenException('Payout service unavailable.');
    }
    const data = await this.payoutService.approveRequest(admin.id, requestId, dto?.reason);
    return { success: true, data };
  }

  @Post('admin/payouts/:id/cancel')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Cancel a payout request and release reserved ledger funds (Active Admin only)' })
  async cancelPayoutRequestForAdmin(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id') requestId: string,
    @Body() dto: PayoutTransitionNoteDto
  ) {
    if (!this.payoutService) {
      throw new ForbiddenException('Payout service unavailable.');
    }
    const data = await this.payoutService.cancelRequest(admin.id, requestId, {
      asAdmin: true,
      reason: dto?.reason,
    });
    return { success: true, data };
  }

  @Post('admin/payouts/:id/dispatch')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Evaluate provider dispatch readiness (fail-closed until PSP onboarding active)' })
  async dispatchPayoutRequest(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id') requestId: string
  ) {
    if (!this.payoutService) {
      throw new ForbiddenException('Payout service unavailable.');
    }
    const data = await this.payoutService.dispatchToProvider(admin.id, requestId);
    return { success: true, data };
  }

  @Post('admin/payouts/simulate')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Run isolated non-production payout simulation (no real transfers or ledger changes)' })
  async runPayoutSimulation(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: RunPayoutSimulationDto
  ) {
    if (!this.payoutService) {
      throw new ForbiddenException('Payout service unavailable.');
    }
    const data = await this.payoutService.runIsolatedSimulation(admin.id, {
      creatorId: dto.creator_id,
      currency: dto.currency,
      amountMinorUnits: dto.amount_minor_units,
      idempotencyKey: dto.idempotency_key,
      simulatedOutcome: dto.simulated_outcome,
    });
    return { success: true, data };
  }

  private resolveProvider(slug: string): PaymentProvider {
    const lower = slug.toLowerCase();
    if (lower === 'stripe') return 'STRIPE';
    if (lower === 'lemon-squeezy' || lower === 'lemonsqueezy') return 'LEMON_SQUEEZY';
    if (lower === 'razorpay') return 'RAZORPAY';
    throw new BadRequestException(`Unknown payment provider webhook route: ${slug}`);
  }
}
