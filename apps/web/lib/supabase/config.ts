const PLACEHOLDER_TOKENS = [
  'placeholder',
  'your-project-id',
  'your-supabase-anon-key',
  'sanitized_',
] as const;

function containsPlaceholderToken(value: string): boolean {
  const lower = value.toLowerCase();
  return PLACEHOLDER_TOKENS.some((token) => lower.includes(token));
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export interface SupabasePublicConfig {
  url: string;
  anonKey: string;
}

/**
 * Validates public Supabase environment configuration consistently across
 * Browser Client, Edge Middleware, and Server Components.
 * Rejects missing values, non-HTTP(S) URLs, and known template placeholders.
 */
export function getSupabasePublicConfig(
  rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL,
  rawAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
): SupabasePublicConfig | null {
  const url = rawUrl?.trim();
  const anonKey = rawAnonKey?.trim();

  if (!url || !anonKey) {
    return null;
  }

  if (containsPlaceholderToken(url) || containsPlaceholderToken(anonKey)) {
    return null;
  }

  if (!isValidHttpUrl(url)) {
    return null;
  }

  return { url, anonKey };
}
