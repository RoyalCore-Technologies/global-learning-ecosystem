import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { UserRole } from '@platform/types';
import { DatabaseService } from '../../database/database.service.js';
import type { AuthenticatedUser } from '../jwt.strategy.js';
import { isFounderMfaSatisfied, isPinnedFounderUser } from '../founder-pin.util.js';

/**
 * Server-authoritative exclusive Founder Master guard.
 *
 * Security guarantees:
 * 1. Never trusts client headers, body fields, or stale JWT role claims.
 * 2. Always verifies live database profile state (`role === 'FOUNDER'`, not banned, not tombstoned).
 * 3. When `FOUNDER_USER_ID` is configured in server environment, strictly pins access to that UUID.
 * 4. Fails closed on missing user, database errors, or ambiguous state.
 * 5. Imposes no paid subscription requirement on the authorized Founder.
 */
@Injectable()
export class FounderGuard implements CanActivate {
  private readonly logger = new Logger(FounderGuard.name);

  constructor(private readonly databaseService: DatabaseService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user: AuthenticatedUser | undefined = request.user;

    if (!user?.id) {
      throw new UnauthorizedException('Authentication required for Founder access.');
    }

    if (!isPinnedFounderUser(user.id)) {
      throw new ForbiddenException(
        'Access Denied: Valid FOUNDER_USER_ID identity pin is required for Founder access.'
      );
    }

    if (!isFounderMfaSatisfied(user)) {
      throw new ForbiddenException(
        'Access Denied: Verified multi-factor authentication (aal2) is required for Founder access.'
      );
    }

    try {
      const db = this.databaseService.getAdminClient();
      const { data: profile, error } = await db
        .from('profiles')
        .select('id, role, is_banned, is_tombstoned')
        .eq('id', user.id)
        .maybeSingle();

      if (error || !profile) {
        this.logger.warn(`FounderGuard fail-closed: profile lookup failed for user ${user.id}`);
        throw new ForbiddenException('Access Denied: Exclusive Founder privileges required.');
      }

      if (profile.is_banned === true || profile.is_tombstoned === true) {
        throw new ForbiddenException('Access Denied: Account is restricted or deactivated.');
      }

      if (profile.role !== UserRole.FOUNDER) {
        throw new ForbiddenException('Access Denied: Exclusive Founder privileges required.');
      }

      return true;
    } catch (err) {
      if (err instanceof ForbiddenException || err instanceof UnauthorizedException) {
        throw err;
      }
      this.logger.error('FounderGuard fail-closed on unexpected error.');
      throw new ForbiddenException('Access Denied: Exclusive Founder verification unavailable.');
    }
  }
}
