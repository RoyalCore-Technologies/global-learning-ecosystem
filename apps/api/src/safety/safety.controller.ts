import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Req,
  UseGuards,
  Inject,
  Optional,
  ParseUUIDPipe,
  ForbiddenException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import type { Request } from 'express';
import { SafetyService } from './safety.service.js';
import { SafetyPolicyService } from './safety-policy.service.js';
import { DeclareAgeDto } from './dto/declare-age.dto.js';
import {
  CreateGuardianConsentDto,
  RedeemConsentDto,
  RevokeConsentDto,
} from './dto/guardian-consent.dto.js';
import { CreateApprovedContactDto } from './dto/approved-contact.dto.js';
import { InitiatePrivacyRequestDto } from './dto/privacy-request.dto.js';
import { BlockUserDto } from './dto/block-user.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { ChildSafetyOfficerGuard } from '../moderation/guards/child-safety-officer.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/jwt.strategy.js';
import type { AgeAssuranceLevel } from '@platform/types';

@ApiTags('Age-Appropriate Design, Safety & Privacy')
@Controller('safety')
export class SafetyController {
  constructor(
    @Inject(SafetyService) private readonly safetyService: SafetyService,
    @Optional() @Inject(SafetyPolicyService) private readonly safetyPolicyService?: SafetyPolicyService
  ) {}

  private extractBearerToken(req: Request): string | undefined {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.substring(7).trim();
    }
    return undefined;
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get current user safety settings, age bracket, and messaging permissions' })
  @ApiResponse({ status: 200, description: 'Safety settings retrieved successfully' })
  async getMySafetySettings(@CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    const settings = await this.safetyService.getMySafetySettings(user.id, this.extractBearerToken(req));
    return {
      success: true,
      data: settings,
    };
  }

  @Patch('declare-age')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Declare birth year and month for age classification and safety defaults' })
  @ApiResponse({ status: 200, description: 'Age declared and privacy defaults applied' })
  @ApiResponse({ status: 400, description: 'Invalid date format' })
  @ApiResponse({ status: 403, description: 'Forbidden: minor self-elevation prohibited' })
  async declareAge(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: DeclareAgeDto
  ) {
    const settings = await this.safetyService.declareAge(user.id, dto);
    return {
      success: true,
      data: settings,
      message: 'Age bracket calibrated. Protective privacy settings have been applied.',
    };
  }

  @Patch('officer/verify-age')
  @UseGuards(JwtAuthGuard, ChildSafetyOfficerGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Elevated age verification or correction by a Child Safety Officer (SEC-P2-02)' })
  @ApiResponse({ status: 200, description: 'Age verified and assurance level updated' })
  @ApiResponse({ status: 403, description: 'Forbidden: CSO only' })
  async officerVerifyAge(
    @CurrentUser() officer: AuthenticatedUser,
    @Body()
    body: {
      target_user_id: string;
      birth_year_month: string;
      verified_level: AgeAssuranceLevel;
    }
  ) {
    const settings = await this.safetyService.officerVerifyAge(
      officer.id,
      body.target_user_id,
      body.birth_year_month,
      body.verified_level
    );
    return {
      success: true,
      data: settings,
      message: 'User age and assurance level successfully updated with audit record.',
    };
  }

  @Post('guardian/consent/request')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Request parental or guardian consent for minor scholar account (SEC-P2-05)' })
  @ApiResponse({ status: 201, description: 'Consent request created and token dispatched out-of-band' })
  @ApiResponse({ status: 400, description: 'Invalid request or self-consent attempt' })
  async requestConsent(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Body() dto: CreateGuardianConsentDto
  ) {
    const result = await this.safetyService.requestGuardianConsent(
      user.id,
      dto,
      user.email,
      this.extractBearerToken(req)
    );
    return {
      success: true,
      data: result,
      message: 'Parental consent invitation generated and dispatched to your guardian.',
    };
  }

  @Post('guardian/consent/redeem')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Redeem guardian consent token via database RPC (SEC-P2-04)' })
  @ApiResponse({ status: 200, description: 'Guardian consent verified and activated' })
  @ApiResponse({ status: 400, description: 'Invalid or expired token' })
  @ApiResponse({ status: 403, description: 'Email mismatch or self-consent violation' })
  async redeemConsent(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Body() dto: RedeemConsentDto
  ) {
    const token = this.extractBearerToken(req);
    const result = await this.safetyService.redeemGuardianConsent(user.id, dto, token);
    return {
      success: true,
      data: result,
      message: 'Guardian consent successfully confirmed. Ward relationship established.',
    };
  }

  @Post('guardian/consent/revoke')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Revoke guardian consent and lock minor communication channels (SEC-P2-04)' })
  @ApiResponse({ status: 200, description: 'Consent revoked and safety locks activated' })
  @ApiResponse({ status: 403, description: 'Unauthorized revocation attempt' })
  async revokeConsent(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Body() dto: RevokeConsentDto
  ) {
    const token = this.extractBearerToken(req);
    const result = await this.safetyService.revokeGuardianConsent(user.id, dto, token);
    return result;
  }

  @Get('guardian/wards')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'List all verified scholar wards linked to this guardian' })
  @ApiResponse({ status: 200, description: 'Wards list retrieved' })
  async getWards(@CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    const wards = await this.safetyService.getWards(user.id, this.extractBearerToken(req));
    return {
      success: true,
      data: wards,
    };
  }

  @Get('guardian/wards/:childId/contacts')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get approved communication contacts for a ward' })
  @ApiResponse({ status: 200, description: 'Approved contacts retrieved' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  async getApprovedContacts(
    @CurrentUser() user: AuthenticatedUser,
    @Param('childId', ParseUUIDPipe) childId: string,
    @Req() req: Request
  ) {
    const contacts = await this.safetyService.getApprovedContacts(
      user.id,
      childId,
      this.extractBearerToken(req)
    );
    return {
      success: true,
      data: contacts,
    };
  }

  @Post('guardian/wards/:childId/contacts')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Add an approved contact for a ward (guardian only, SEC-P2-06)' })
  @ApiResponse({ status: 201, description: 'Contact approved successfully' })
  @ApiResponse({ status: 403, description: 'Forbidden: not verified guardian or scope violated' })
  async addApprovedContact(
    @CurrentUser() user: AuthenticatedUser,
    @Param('childId', ParseUUIDPipe) childId: string,
    @Body() dto: CreateApprovedContactDto,
    @Req() req: Request
  ) {
    const contact = await this.safetyService.addApprovedContact(
      user.id,
      childId,
      dto,
      this.extractBearerToken(req)
    );
    return {
      success: true,
      data: contact,
      message: 'Approved contact registered.',
    };
  }

  @Delete('guardian/wards/:childId/contacts/:contactId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Remove an approved contact for a ward (guardian only)' })
  @ApiResponse({ status: 200, description: 'Approved contact removed' })
  @ApiResponse({ status: 403, description: 'Forbidden: not verified guardian' })
  async removeApprovedContact(
    @CurrentUser() user: AuthenticatedUser,
    @Param('childId') childId: string,
    @Param('contactId') contactId: string,
    @Req() req: Request
  ) {
    const result = await this.safetyService.removeApprovedContact(
      user.id,
      childId,
      contactId,
      this.extractBearerToken(req)
    );
    return result;
  }

  @Post('privacy-requests')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Initiate a statutory GDPR or COPPA privacy request' })
  @ApiResponse({ status: 201, description: 'Privacy request recorded' })
  async submitPrivacyRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Body() dto: InitiatePrivacyRequestDto
  ) {
    const request = await this.safetyService.submitPrivacyRequest(
      user.id,
      dto,
      this.extractBearerToken(req)
    );
    return {
      success: true,
      data: request,
      message:
        dto.request_type === 'DELETE'
          ? 'Account deletion requested. A 30-day cooling off period has begun before tombstone execution.'
          : 'Data export request queued for processing.',
    };
  }

  @Delete('privacy-requests/:id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Cancel a pending privacy request during the cooling-off period' })
  @ApiResponse({ status: 200, description: 'Privacy request cancelled' })
  @ApiResponse({ status: 400, description: 'Cannot cancel non-pending request' })
  @ApiResponse({ status: 404, description: 'Request not found' })
  async cancelPrivacyRequest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') requestId: string,
    @Req() req: Request
  ) {
    const result = await this.safetyService.cancelPrivacyRequest(
      user.id,
      requestId,
      this.extractBearerToken(req)
    );
    return result;
  }

  @Get('privacy-requests')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'List user statutory privacy requests' })
  @ApiResponse({ status: 200, description: 'Privacy requests retrieved' })
  async getMyPrivacyRequests(@CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    const requests = await this.safetyService.getMyPrivacyRequests(
      user.id,
      this.extractBearerToken(req)
    );
    return {
      success: true,
      data: requests,
    };
  }

  @Get('policy/capabilities')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Evaluate server-authoritative age & child-safety capabilities for current user' })
  async getMySafetyCapabilities(@CurrentUser() user: AuthenticatedUser) {
    if (!this.safetyPolicyService) {
      throw new ForbiddenException('Safety policy service unavailable.');
    }
    const data = await this.safetyPolicyService.evaluateCapabilities(user.id);
    return { success: true, data };
  }

  @Get('blocks')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'List accounts blocked by the current user' })
  async listBlockedUsers(@CurrentUser() user: AuthenticatedUser) {
    const data = await this.safetyService.listBlockedUsers(user.id);
    return { success: true, data };
  }

  @Post('blocks')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Block another user across messaging, follows, and discovery' })
  async blockUser(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: BlockUserDto
  ) {
    const data = await this.safetyService.blockUser(user.id, dto.target_user_id);
    return { success: true, data };
  }

  @Delete('blocks/:targetUserId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Remove an active user block' })
  async unblockUser(
    @CurrentUser() user: AuthenticatedUser,
    @Param('targetUserId', ParseUUIDPipe) targetUserId: string
  ) {
    const result = await this.safetyService.unblockUser(user.id, targetUserId);
    return result;
  }
}
