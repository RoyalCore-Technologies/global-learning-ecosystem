import * as crypto from 'crypto';

export interface IdempotencyScopeParams {
  operation: 'checkout' | 'refund' | 'payout' | 'status_query' | string;
  userId: string;
  entityId?: string;
  amountMinorUnits?: number;
  currency?: string;
  nonce?: string | number;
}

const IDEMPOTENCY_KEY_PREFIX = 'idem_';
const IDEMPOTENCY_KEY_REGEX = /^idem_[a-z0-9_-]+_[a-f0-9]{32}$/i;

/**
 * Normalizes input parameters into a deterministic, canonical string for hashing.
 * Explicitly excludes personal identifiers, email, card details, or auth tokens.
 */
function createCanonicalOperationSignature(params: IdempotencyScopeParams): string {
  const parts = [
    `op:${params.operation.toLowerCase().trim()}`,
    `user:${params.userId.trim()}`,
    params.entityId ? `entity:${params.entityId.trim()}` : '',
    params.amountMinorUnits !== undefined ? `amt:${params.amountMinorUnits}` : '',
    params.currency ? `curr:${params.currency.toUpperCase().trim()}` : '',
    params.nonce !== undefined ? `nonce:${params.nonce}` : '',
  ].filter(Boolean);

  return parts.join('|');
}

/**
 * Generates a stable, operation-scoped idempotency key.
 * 
 * Guarantees:
 * 1. Deterministic & Stable: Identical parameters produce the exact same key across retries.
 * 2. Scoped & Unique: Different operations, users, amounts, or entities produce completely distinct keys.
 * 3. Privacy-Safe: Never embeds sensitive PII, passwords, card details, or credentials in the key.
 */
export function generateIdempotencyKey(params: IdempotencyScopeParams): string {
  if (!params.operation || typeof params.operation !== 'string') {
    throw new Error('Idempotency key generation requires a valid operation identifier');
  }
  if (!params.userId || typeof params.userId !== 'string') {
    throw new Error('Idempotency key generation requires a valid userId');
  }

  const cleanOp = params.operation.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  const signature = createCanonicalOperationSignature(params);
  const hash = crypto.createHash('sha256').update(signature, 'utf8').digest('hex').substring(0, 32);

  return `${IDEMPOTENCY_KEY_PREFIX}${cleanOp}_${hash}`;
}

/**
 * Validates whether a string matches the standard Learnova idempotency key format.
 */
export function isValidIdempotencyKey(key: unknown): boolean {
  if (typeof key !== 'string') return false;
  return IDEMPOTENCY_KEY_REGEX.test(key);
}

/**
 * Generates a unique, non-sensitive correlation trace ID for transient request logging.
 */
export function generateCorrelationTraceId(): string {
  const timestamp = Date.now().toString(36);
  const random = crypto.randomBytes(8).toString('hex');
  return `req_${timestamp}_${random}`;
}
