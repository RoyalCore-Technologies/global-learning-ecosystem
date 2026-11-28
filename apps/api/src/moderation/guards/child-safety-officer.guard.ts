import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service.js';
import type { AuthenticatedUser } from '../../auth/jwt.strategy.js';

@Injectable()
export class ChildSafetyOfficerGuard implements CanActivate {
  constructor(private readonly databaseService: DatabaseService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user: AuthenticatedUser | undefined = request.user;

    if (!user) {
      throw new ForbiddenException('Access Denied: Authentication required.');
    }

    // Explicit check: only designated Child Safety Officers possess access to child safety queues.
    // SEC-P2-01: General platform administrators without designated CSO authorization are strictly denied.
    const client = this.databaseService.getClient();
    const { data: safetySettings, error } = await client
      .from('profile_safety_settings')
      .select('is_child_safety_officer')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error || !safetySettings || !safetySettings.is_child_safety_officer) {
      throw new ForbiddenException(
        'Access Denied: Dedicated Child Safety Officer credentials required. General administrator authority is insufficient.'
      );
    }

    return true;
  }
}
