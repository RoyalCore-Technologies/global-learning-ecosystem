import { Controller, Get, Query, UseGuards, DefaultValuePipe, ParseIntPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { FounderGuard } from '../auth/guards/founder.guard.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthenticatedUser } from '../auth/jwt.strategy.js';
import { DatabaseService } from '../database/database.service.js';

@ApiTags('Founder Master Console')
@ApiBearerAuth('JWT-auth')
@Controller('founder')
@UseGuards(JwtAuthGuard, FounderGuard)
@Throttle({ default: { limit: 30, ttl: 60000 } })
export class FounderController {
  constructor(private readonly databaseService: DatabaseService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Exclusive Founder Master status & operational overview' })
  @ApiResponse({ status: 200, description: 'Founder overview retrieved' })
  @ApiResponse({ status: 403, description: 'Forbidden: Exclusive Founder access required' })
  async getOverview(@CurrentUser() user: AuthenticatedUser) {
    const db = this.databaseService.getAdminClient();

    await db.from('system_audit_logs').insert({
      actor_id: user.id,
      action: 'FOUNDER_OVERVIEW_ACCESSED',
      entity_type: 'FOUNDER_CONSOLE',
      entity_id: user.id,
      metadata: {
        environment: process.env.NODE_ENV || 'development',
      },
    });

    return {
      success: true,
      role: 'FOUNDER',
      subscriptionRequired: false,
      environment: process.env.NODE_ENV || 'development',
      payoutsEnabled: false,
      demoMode: process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Exclusive Founder read-only access to recent system audit logs' })
  async getAuditLogs(
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number
  ) {
    const safeLimit = Math.max(1, Math.min(limit, 100));
    const db = this.databaseService.getAdminClient();
    const { data, error } = await db
      .from('system_audit_logs')
      .select('id, actor_id, action, entity_type, entity_id, metadata, created_at')
      .order('created_at', { ascending: false })
      .limit(safeLimit);

    if (error) {
      return { success: false, data: [] };
    }

    return {
      success: true,
      data: data ?? [],
    };
  }
}
