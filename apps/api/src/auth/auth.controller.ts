import { Controller, Get, Optional, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { CurrentUser } from './current-user.decorator.js';
import type { AuthenticatedUser } from './jwt.strategy.js';
import { DatabaseService } from '../database/database.service.js';

export interface UserProfileResponse {
  id: string;
  email?: string;
  dbRole: string;
  role: string;
  verificationStatus: string;
  authenticatedAt: string;
}

@ApiTags('Authentication & Identity')
@ApiBearerAuth('JWT-auth')
@Controller('auth')
export class AuthController {
  constructor(@Optional() private readonly databaseService?: DatabaseService) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({ summary: 'Retrieve verified user identity and role from active JWT session' })
  @ApiResponse({
    status: 200,
    description: 'User profile successfully resolved from verified JWT',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized: Invalid, expired, or missing JWT Bearer token',
  })
  async getProfile(@CurrentUser() user: AuthenticatedUser): Promise<UserProfileResponse> {
    let resolvedRole = user.role;
    let verificationStatus = user.role === 'ADMIN' ? 'VERIFIED' : 'NONE';

    if (this.databaseService) {
      const db = this.databaseService.getAdminClient();
      const { data: profile } = await db
        .from('profiles')
        .select('role, verification_status')
        .eq('id', user.id)
        .maybeSingle();

      if (profile) {
        if (profile.role) {
          resolvedRole = profile.role;
        }
        if (profile.verification_status) {
          verificationStatus = profile.verification_status;
        }
      }
    }

    return {
      id: user.id,
      email: user.email,
      dbRole: user.dbRole,
      role: resolvedRole,
      verificationStatus,
      authenticatedAt: new Date().toISOString(),
    };
  }
}
