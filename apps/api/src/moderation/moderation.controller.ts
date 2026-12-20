import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  Req,
  UseGuards,
  ParseIntPipe,
  ParseUUIDPipe,
  DefaultValuePipe,
  Inject,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ModerationService } from './moderation.service.js';
import { CreateReportDto } from './dto/create-report.dto.js';
import { AppealReportDto, ResolveReportDto, ReviewAppealDto } from './dto/resolve-report.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { AdminGuard } from './guards/admin.guard.js';
import { ChildSafetyOfficerGuard } from './guards/child-safety-officer.guard.js';
import { AllowPinnedFounder } from '../auth/founder-pin.util.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { DatabaseService } from '../database/database.service.js';
import type { AuthenticatedUser } from '../auth/jwt.strategy.js';
import type { ReportStatus, SafetyReportSeverity } from '@platform/types';

@ApiTags('Trust, Safety & Moderation')
@Controller('reports')
export class ModerationController {
  constructor(
    @Inject(ModerationService) private readonly moderationService: ModerationService,
    @Inject(DatabaseService) private readonly databaseService: DatabaseService
  ) {}

  private extractBearerToken(req?: Request): string | undefined {
    const authHeader = req?.headers?.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.substring(7).trim();
    }
    return undefined;
  }

  private async isUserChildSafetyOfficer(userId: string): Promise<boolean> {
    const client = this.databaseService.getAdminClient();
    const [safetyRes, profileRes] = await Promise.all([
      client
        .from('profile_safety_settings')
        .select('is_child_safety_officer')
        .eq('user_id', userId)
        .maybeSingle(),
      client
        .from('profiles')
        .select('is_banned, is_tombstoned')
        .eq('id', userId)
        .maybeSingle(),
    ]);
    return (
      safetyRes.data?.is_child_safety_officer === true &&
      profileRes.data?.is_banned === false &&
      profileRes.data?.is_tombstoned === false
    );
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Submit an abuse, harassment, safety, or academic misconduct report' })
  @ApiResponse({ status: 201, description: 'Report filed successfully' })
  @ApiResponse({ status: 400, description: 'Validation error or duplicate report' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async createReport(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateReportDto,
    @Req() req?: Request
  ) {
    const report = await this.moderationService.createReport(
      user.id,
      dto,
      this.extractBearerToken(req)
    );
    return {
      success: true,
      data: report,
      message: 'Thank you for helping keep the Learnova ecosystem safe and academically rigorous.',
    };
  }

  @Get()
  @UseGuards(JwtAuthGuard, AdminGuard)
  @AllowPinnedFounder('MODERATION_READ')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get active moderation report queue' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'status', required: false, enum: ['PENDING', 'INVESTIGATING', 'RESOLVED', 'DISMISSED'] })
  @ApiQuery({ name: 'severity', required: false, enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] })
  @ApiQuery({ name: 'is_child_safety_alert', required: false, type: Boolean })
  @ApiQuery({ name: 'assigned_specialist_id', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Reports queue retrieved' })
  @ApiResponse({ status: 403, description: 'Forbidden: admin only' })
  async getReportsQueue(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query('status') status?: ReportStatus,
    @Query('severity') severity?: SafetyReportSeverity,
    @Query('is_child_safety_alert') isChildSafetyAlert?: string,
    @Query('assigned_specialist_id') assignedSpecialistId?: string,
    @Req() req?: Request
  ) {
    // SEC-P2-01: CSO status requires explicit is_child_safety_officer verification (no general admin bypass)
    const isCSO = await this.isUserChildSafetyOfficer(user.id);
    const parsedAlert =
      isChildSafetyAlert !== undefined ? isChildSafetyAlert === 'true' : undefined;

    const result = await this.moderationService.getReportsQueue(
      page,
      Math.min(limit, 50),
      {
        status,
        severity,
        is_child_safety_alert: parsedAlert,
        assigned_specialist_id: assignedSpecialistId,
      },
      user.id,
      isCSO,
      this.extractBearerToken(req)
    );
    return {
      success: true,
      ...result,
    };
  }

  @Get('child-safety/queue')
  @UseGuards(JwtAuthGuard, ChildSafetyOfficerGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get dedicated child safety alert queue (Child Safety Officers only)' })
  @ApiResponse({ status: 200, description: 'Child safety queue retrieved' })
  @ApiResponse({ status: 403, description: 'Forbidden: Child Safety Officers only' })
  async getChildSafetyQueue(
    @CurrentUser() user: AuthenticatedUser,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
    @Query('status') status?: ReportStatus,
    @Query('severity') severity?: SafetyReportSeverity,
    @Req() req?: Request
  ) {
    const result = await this.moderationService.getReportsQueue(
      page,
      Math.min(limit, 50),
      {
        status,
        severity,
        is_child_safety_alert: true,
      },
      user.id,
      true,
      this.extractBearerToken(req)
    );
    return {
      success: true,
      ...result,
    };
  }

  @Get('telemetry')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @AllowPinnedFounder('MODERATION_READ')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get platform operational telemetry counts (Admin only)' })
  @ApiResponse({ status: 200, description: 'Telemetry counts retrieved' })
  @ApiResponse({ status: 403, description: 'Forbidden: Admin access required' })
  async getTelemetry(@Req() req?: Request) {
    const client = this.databaseService.getClient(this.extractBearerToken(req));

    const [profilesRes, coursesRes, communitiesRes, pendingReportsRes] = await Promise.all([
      client.from('profiles').select('id', { count: 'exact', head: true }),
      client.from('courses').select('id', { count: 'exact', head: true }),
      client.from('communities').select('id', { count: 'exact', head: true }),
      client
        .from('reports')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'PENDING'),
    ]);

    return {
      success: true,
      data: {
        activeUsers: profilesRes.error ? null : (profilesRes.count ?? 0),
        totalCourses: coursesRes.error ? null : (coursesRes.count ?? 0),
        totalCommunities: communitiesRes.error ? null : (communitiesRes.count ?? 0),
        pendingReports: pendingReportsRes.error ? null : (pendingReportsRes.count ?? 0),
        generatedAt: new Date().toISOString(),
      },
    };
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @AllowPinnedFounder('MODERATION_READ')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Get report by ID with strict child safety authorization' })
  @ApiResponse({ status: 200, description: 'Report retrieved' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Report not found' })
  async getReportById(
    @Param('id') reportId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req?: Request
  ) {
    const isCSO = await this.isUserChildSafetyOfficer(user.id);
    const report = await this.moderationService.getReportById(
      reportId,
      user.id,
      isCSO,
      this.extractBearerToken(req)
    );
    return {
      success: true,
      data: report,
    };
  }

  @Get(':id/evidence')
  @UseGuards(JwtAuthGuard, ChildSafetyOfficerGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Retrieve preserved forensic evidence snapshot (Child Safety Officers only)' })
  @ApiResponse({ status: 200, description: 'Evidence snapshot retrieved' })
  @ApiResponse({ status: 403, description: 'Forbidden: CSO only' })
  @ApiResponse({ status: 404, description: 'Evidence not found' })
  async getForensicEvidence(
    @Param('id') reportId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req?: Request
  ) {
    const evidence = await this.moderationService.getForensicEvidence(
      reportId,
      user.id,
      this.extractBearerToken(req)
    );
    return {
      success: true,
      data: evidence,
    };
  }

  @Patch(':id/assign')
  @UseGuards(JwtAuthGuard, ChildSafetyOfficerGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Assign a safety specialist to investigate a report' })
  @ApiResponse({ status: 200, description: 'Specialist assigned successfully' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Report not found' })
  async assignSpecialist(
    @Param('id', ParseUUIDPipe) reportId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body('specialist_id', ParseUUIDPipe) specialistId: string,
    @Req() req?: Request
  ) {
    const updated = await this.moderationService.assignSpecialist(
      reportId,
      specialistId,
      user.id,
      this.extractBearerToken(req)
    );
    return {
      success: true,
      data: updated,
      message: 'Specialist assigned to report.',
    };
  }

  @Patch(':id/resolve')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @AllowPinnedFounder('MODERATION_RESOLVE')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Resolve a moderation report with auditable action' })
  @ApiResponse({ status: 200, description: 'Report resolved successfully' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 404, description: 'Report not found' })
  async resolveReport(
    @Param('id') reportId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ResolveReportDto,
    @Req() req?: Request
  ) {
    const isCSO = await this.isUserChildSafetyOfficer(user.id);
    const resolved = await this.moderationService.resolveReport(
      reportId,
      user.id,
      dto,
      isCSO,
      this.extractBearerToken(req)
    );
    return {
      success: true,
      data: resolved,
      message: `Report resolved as ${dto.status}.`,
    };
  }

  @Get('me/submitted')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Track status of safety reports submitted by the authenticated reporter' })
  async getMySubmittedReports(@CurrentUser() user: AuthenticatedUser) {
    const data = await this.moderationService.getMyReports(user.id);
    return { success: true, data };
  }

  @Get('me/enforcement')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'List resolved enforcement decisions affecting the authenticated user for appeals' })
  async getMyEnforcementActions(@CurrentUser() user: AuthenticatedUser, @Req() req?: Request) {
    const data = await this.moderationService.getMyEnforcementActions(
      user.id,
      this.extractBearerToken(req)
    );
    return { success: true, data };
  }

  @Post(':id/appeal')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Submit an appeal against a resolved moderation enforcement decision' })
  async submitAppeal(
    @Param('id') reportId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AppealReportDto
  ) {
    const data = await this.moderationService.submitAppeal(reportId, user.id, dto.appeal_reason);
    return { success: true, data };
  }

  @Patch(':id/appeal/review')
  @UseGuards(JwtAuthGuard, AdminGuard)
  @AllowPinnedFounder('MODERATION_RESOLVE')
  @ApiBearerAuth('JWT-auth')
  @ApiOperation({ summary: 'Review an appeal with a distinct authorized reviewer (no self-review)' })
  async reviewAppeal(
    @Param('id') reportId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ReviewAppealDto
  ) {
    const isCSO = await this.isUserChildSafetyOfficer(user.id);
    const data = await this.moderationService.reviewAppeal(
      reportId,
      user.id,
      dto.decision,
      dto.decision_notes,
      isCSO
    );
    return { success: true, data };
  }
}
