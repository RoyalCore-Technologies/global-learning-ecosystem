import { SetMetadata } from '@nestjs/common';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ZERO_UUID_SENTINEL = '00000000-0000-0000-0000-000000000000';

export type FounderPermission =
  | 'FOUNDER_CONSOLE'
  | 'MODERATION_READ'
  | 'MODERATION_RESOLVE';

export const FOUNDER_PERMISSIONS_KEY = 'founder_permissions';

/**
 * Explicitly grants pinned FOUNDER access to a specific AdminGuard-protected route.
 * Routes without this decorator remain strictly ADMIN-only.
 */
export const AllowPinnedFounder = (...permissions: FounderPermission[]) =>
  SetMetadata(FOUNDER_PERMISSIONS_KEY, permissions);

/**
 * Resolves and validates FOUNDER_USER_ID.
 * Fails closed (returns null) if missing, blank, placeholder, all-zero sentinel, or non-UUID.
 */
export function resolveValidFounderPin(
  env: Record<string, string | undefined> = process.env
): string | null {
  const raw = env.FOUNDER_USER_ID?.trim();
  if (!raw) return null;
  if (raw === ZERO_UUID_SENTINEL) return null;
  if (!UUID_REGEX.test(raw)) return null;
  return raw.toLowerCase();
}

/**
 * Returns true only when FOUNDER_USER_ID is validly configured and matches userId.
 */
export function isPinnedFounderUser(
  userId?: string | null,
  env: Record<string, string | undefined> = process.env
): boolean {
  if (!userId) return false;
  const pin = resolveValidFounderPin(env);
  if (!pin) return false;
  return userId.trim().toLowerCase() === pin;
}

/**
 * Checks whether Supabase JWT Authenticator Assurance Level (aal2) is satisfied
 * when MFA enforcement is active (production or FOUNDER_REQUIRE_MFA=true).
 */
export function isFounderMfaSatisfied(
  user?: { aal?: string } | null,
  env: Record<string, string | undefined> = process.env
): boolean {
  const mfaRequired = env.NODE_ENV === 'production' || env.FOUNDER_REQUIRE_MFA === 'true';
  if (!mfaRequired) {
    return true;
  }
  return user?.aal === 'aal2';
}
