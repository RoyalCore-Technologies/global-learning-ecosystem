import { Injectable, CanActivate, ExecutionContext, ForbiddenException, Inject } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service.js';
import type { AuthenticatedUser } from '../../auth/jwt.strategy.js';

@Injectable()
export class ChildSafetyOfficerGuard implements CanActivate {
  constructor(
    @Inject(DatabaseService) private readonly databaseService: DatabaseService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user: AuthenticatedUser | undefined = request.user;

    if (!user) {
      throw new ForbiddenException('Access Denied: Authentication required.');
    }

    if (!this.databaseService) {
      throw new ForbiddenException('Access Denied: Safety authority database unavailable.');
    }

    // Explicit check: designated Child Safety Officers must ALSO be active, unbanned, and untombstoned in DB.
    const adminClient = this.databaseService.getAdminClient();
    const [safetyRes, profileRes] = await Promise.all([
      adminClient
        .from('profile_safety_settings')
        .select('is_child_safety_officer')
        .eq('user_id', user.id)
        .maybeSingle(),
      adminClient
        .from('profiles')
        .select('is_banned, is_tombstoned')
        .eq('id', user.id)
        .maybeSingle(),
    ]);

    if (
      safetyRes.error ||
      !safetyRes.data ||
      !safetyRes.data.is_child_safety_officer ||
      profileRes.error ||
      !profileRes.data ||
      profileRes.data.is_banned ||
      profileRes.data.is_tombstoned
    ) {
      throw new ForbiddenException(
        'Access Denied: Active Child Safety Officer credentials required.'
      );
    }

    return true;
  }
}
