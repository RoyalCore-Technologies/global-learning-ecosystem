import { Injectable, CanActivate, ExecutionContext, ForbiddenException, Optional, Inject } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@platform/types';
import type { AuthenticatedUser } from '../../auth/jwt.strategy.js';
import { DatabaseService } from '../../database/database.service.js';
import {
  FOUNDER_PERMISSIONS_KEY,
  type FounderPermission,
  isFounderMfaSatisfied,
  isPinnedFounderUser,
} from '../../auth/founder-pin.util.js';

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(
    @Optional() @Inject(DatabaseService) private readonly databaseService?: DatabaseService,
    @Optional() @Inject(Reflector) private readonly reflector?: Reflector
  ) {}

  canActivate(context: ExecutionContext): boolean | Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user: AuthenticatedUser | undefined = request.user;

    const allowedFounderPerms =
      this.reflector && typeof context.getHandler === 'function' && typeof context.getClass === 'function'
        ? this.reflector.getAllAndOverride<FounderPermission[]>(FOUNDER_PERMISSIONS_KEY, [
            context.getHandler(),
            context.getClass(),
          ]) || []
        : [];
    const routeAllowsFounder = allowedFounderPerms.length > 0;

    if (!user) {
      throw new ForbiddenException('Access Denied: Platform administrator credentials required.');
    }

    if (user.role === UserRole.FOUNDER) {
      if (!routeAllowsFounder) {
        throw new ForbiddenException(
          'Access Denied: Least-privilege separation requires explicit Founder permission for this operation.'
        );
      }
      if (!isPinnedFounderUser(user.id)) {
        throw new ForbiddenException('Access Denied: Valid FOUNDER_USER_ID identity pin required.');
      }
      if (!isFounderMfaSatisfied(user)) {
        throw new ForbiddenException(
          'Access Denied: Verified multi-factor authentication (aal2) is required.'
        );
      }
    } else if (user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Access Denied: Platform administrator credentials required.');
    }

    if (this.databaseService) {
      return this.verifyActiveDbAuthority(user.id, routeAllowsFounder, user);
    }

    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException(
        'Access Denied: Active administrator DB authority is unavailable in production.'
      );
    }

    return true;
  }

  private async verifyActiveDbAuthority(
    userId: string,
    routeAllowsFounder: boolean,
    user: AuthenticatedUser
  ): Promise<boolean> {
    const db = this.databaseService!.getAdminClient();
    const { data: profile, error } = await db
      .from('profiles')
      .select('role, is_banned, is_tombstoned')
      .eq('id', userId)
      .maybeSingle();

    const isAuthorizedFounder =
      routeAllowsFounder &&
      profile?.role === UserRole.FOUNDER &&
      isPinnedFounderUser(userId) &&
      isFounderMfaSatisfied(user);

    if (
      error ||
      !profile ||
      (profile.role !== UserRole.ADMIN && !isAuthorizedFounder) ||
      profile.is_banned ||
      profile.is_tombstoned
    ) {
      throw new ForbiddenException('Access Denied: Active platform administrator DB authority required.');
    }

    return true;
  }
}
