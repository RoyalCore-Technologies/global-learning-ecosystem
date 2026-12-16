import { Injectable, ForbiddenException } from '@nestjs/common';
import { UserRole, isPrivilegedRole, isFounderRole, canUserSelfAssignRole } from '@platform/types';

@Injectable()
export class RoleSecurityService {
  /**
   * Enforces server-side zero-trust role assignment validation.
   * Prevents client-side self-assignment of privileged roles AND blocks
   * even ordinary administrators from assigning the exclusive FOUNDER role.
   */
  assertCanAssignRole(targetRole: UserRole | string, isServiceOrAdmin = false): void {
    if (isFounderRole(targetRole)) {
      throw new ForbiddenException(
        'Exclusive FOUNDER role cannot be assigned through public registration, profile updates, or standard administrative endpoints.'
      );
    }

    if (isServiceOrAdmin) {
      return; // Administrative escalation allowed for non-FOUNDER roles via verified admin / service-role routines
    }

    if (isPrivilegedRole(targetRole)) {
      throw new ForbiddenException(
        `Privileged role [${targetRole}] cannot be self-assigned. Formal verification, institutional vetting, or administrative promotion is required.`
      );
    }

    if (!canUserSelfAssignRole(targetRole)) {
      throw new ForbiddenException(`Invalid or unauthorized role assignment: [${targetRole}].`);
    }
  }

  /**
   * Validates a profile mutation payload to ensure that role modifications
   * cannot be smuggled through generic profile update endpoints.
   */
  sanitizeProfileMutation<T extends { role?: UserRole | string }>(
    payload: T,
    isServiceOrAdmin = false
  ): T {
    if (payload.role !== undefined) {
      this.assertCanAssignRole(payload.role, isServiceOrAdmin);
    }
    return payload;
  }
}
