import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { CreatorEligibilityService } from './creator-eligibility.service.js';
import { ApplyCreatorVerificationDto } from './dto/apply-creator-verification.dto.js';
import { ReviewCreatorVerificationDto } from './dto/review-creator-verification.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { AdminGuard } from '../moderation/guards/admin.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/jwt.strategy.js';

@ApiTags('Creator Eligibility & Verification')
@Controller('creator/eligibility')
export class CreatorEligibilityController {
  constructor(private readonly creatorEligibilityService: CreatorEligibilityService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Retrieve server-authoritative creator, monetization, and payout eligibility' })
  @ApiResponse({ status: 200, description: 'Eligibility evaluation returned cleanly' })
  async getMyEligibility(@CurrentUser() user: AuthenticatedUser) {
    const data = await this.creatorEligibilityService.evaluateUserEligibility(user.id);
    return {
      success: true,
      data,
    };
  }

  @Post('apply')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Submit non-PII academic creator verification application (adults only)' })
  @ApiResponse({ status: 201, description: 'Verification status updated to PENDING' })
  @ApiResponse({ status: 403, description: 'Forbidden for minor, age-unassured, or restricted accounts' })
  async applyForVerification(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ApplyCreatorVerificationDto
  ) {
    const data = await this.creatorEligibilityService.applyForCreatorVerification(user.id, dto);
    return {
      success: true,
      data,
      message: 'Creator verification application submitted for administrative review.',
    };
  }

  @Get('requests')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Retrieve current user non-PII creator verification request history' })
  @ApiResponse({ status: 200, description: 'Verification requests retrieved cleanly' })
  async getMyRequests(@CurrentUser() user: AuthenticatedUser) {
    const data = await this.creatorEligibilityService.getMyVerificationRequests(user.id);
    return {
      success: true,
      data,
    };
  }

  @Get('admin/:userId')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Inspect target user creator eligibility (Admin only, non-PII)' })
  async getTargetEligibility(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('userId') targetUserId: string
  ) {
    const data = await this.creatorEligibilityService.getAdminTargetEligibility(
      admin.id,
      targetUserId
    );
    return {
      success: true,
      data,
    };
  }

  @Get('admin/:userId/requests')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Inspect target user non-PII verification request history (Admin only)' })
  async getTargetRequests(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('userId') targetUserId: string
  ) {
    const data = await this.creatorEligibilityService.getAdminVerificationRequests(
      admin.id,
      targetUserId
    );
    return {
      success: true,
      data,
    };
  }

  @Patch('admin/:userId/verification')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Approve or reject creator verification status with audit logging (Admin only)' })
  async reviewVerification(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('userId') targetUserId: string,
    @Body() dto: ReviewCreatorVerificationDto
  ) {
    const data = await this.creatorEligibilityService.reviewCreatorVerification(
      admin.id,
      targetUserId,
      dto
    );
    return {
      success: true,
      data,
      message: `Creator verification updated to ${data.verification_status}.`,
    };
  }
}
