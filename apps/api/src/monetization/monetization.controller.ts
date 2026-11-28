import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Req,
  Headers,
  HttpCode,
  HttpStatus,
  UseGuards,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiBody } from '@nestjs/swagger';
import type { Request } from 'express';
import { PaymentProvider, CheckoutSessionRequest } from '@platform/types';
import { MonetizationService } from './monetization.service.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/jwt.strategy.js';
import { AUTHORIZED_COURSE_CREATOR_ROLES } from '../courses/guards/instructor.guard.js';

@ApiTags('Monetization & Webhooks')
@Controller('monetization')
export class MonetizationController {
  constructor(private readonly monetizationService: MonetizationService) {}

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

    const earnings = await this.monetizationService.getCreatorEarningsSummary(user.id);
    return {
      success: true,
      data: earnings,
    };
  }

  private resolveProvider(slug: string): PaymentProvider {
    const lower = slug.toLowerCase();
    if (lower === 'stripe') return 'STRIPE';
    if (lower === 'lemon-squeezy' || lower === 'lemonsqueezy') return 'LEMON_SQUEEZY';
    if (lower === 'razorpay') return 'RAZORPAY';
    throw new BadRequestException(`Unknown payment provider webhook route: ${slug}`);
  }
}
