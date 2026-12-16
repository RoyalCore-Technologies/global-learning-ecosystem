import { Injectable, CanActivate, ExecutionContext, ForbiddenException, Optional, Inject } from '@nestjs/common';
import { UserRole } from '@platform/types';
import type { AuthenticatedUser } from '../../auth/jwt.strategy.js';
import { DatabaseService } from '../../database/database.service.js';

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    @Optional() @Inject(DatabaseService) private readonly databaseService?: DatabaseService
  ) {}

  canActivate(context: ExecutionContext): boolean | Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user: AuthenticatedUser | undefined = request.user;

    if (!user || user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Access Denied: Platform administrator credentials required.');
    }

    if (this.databaseService) {
      return this.verifyActiveDbAdmin(user.id);
    }

    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException(
        'Access Denied: Active administrator DB authority is unavailable in production.'
      );
    }

    return true;
  }

  private async verifyActiveDbAdmin(userId: string): Promise<boolean> {
    const db = this.databaseService!.getAdminClient();
    const { data: profile, error } = await db
      .from('profiles')
      .select('role, is_banned, is_tombstoned')
      .eq('id', userId)
      .maybeSingle();

    if (
      error ||
      !profile ||
      profile.role !== UserRole.ADMIN ||
      profile.is_banned ||
      profile.is_tombstoned
    ) {
      throw new ForbiddenException('Access Denied: Active platform administrator DB authority required.');
    }

    return true;
  }
}
