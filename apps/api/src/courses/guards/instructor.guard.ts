import { Injectable, CanActivate, ExecutionContext, ForbiddenException, Optional } from '@nestjs/common';
import { UserRole } from '@platform/types';
import type { AuthenticatedUser } from '../../auth/jwt.strategy.js';
import { CreatorEligibilityService } from '../../creator-eligibility/creator-eligibility.service.js';

export const AUTHORIZED_COURSE_CREATOR_ROLES: readonly UserRole[] = [
  UserRole.EDUCATOR,
  UserRole.CREATOR,
  UserRole.RESEARCHER,
  UserRole.ADMIN,
] as const;

@Injectable()
export class InstructorGuard implements CanActivate {
  constructor(
    @Optional() private readonly creatorEligibilityService?: CreatorEligibilityService
  ) {}

  canActivate(context: ExecutionContext): boolean | Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user: AuthenticatedUser | undefined = request.user;

    if (!user || !AUTHORIZED_COURSE_CREATOR_ROLES.includes(user.role)) {
      throw new ForbiddenException(
        'Access Denied: Course authoring requires verified EDUCATOR, CREATOR, RESEARCHER, or ADMIN credentials.'
      );
    }

    if (this.creatorEligibilityService) {
      return this.creatorEligibilityService
        .assertCanAuthorEducationalContent(user.id)
        .then(() => true);
    }

    return true;
  }
}
