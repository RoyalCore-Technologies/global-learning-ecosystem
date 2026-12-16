import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabasePublicConfig } from './config';

let client: SupabaseClient | undefined;
let clientConfigKey: string | undefined;

export class SupabaseConfigurationError extends Error {
  constructor() {
    super(
      'Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.'
    );
    this.name = 'SupabaseConfigurationError';
  }
}

export function isSupabaseBrowserConfigured(): boolean {
  return getSupabasePublicConfig() !== null;
}

/**
 * Creates or reuses a client-side Supabase instance.
 * Uses only the public URL and anon key.
 * Never accesses privileged service-role credentials.
 */
export function getSupabaseBrowserClient(): SupabaseClient {
  const config = getSupabasePublicConfig();
  if (!config) {
    throw new SupabaseConfigurationError();
  }

  const nextConfigKey = `${config.url}::${config.anonKey}`;

  if (client && clientConfigKey === nextConfigKey) {
    return client;
  }

  client = createBrowserClient(config.url, config.anonKey);
  clientConfigKey = nextConfigKey;

  return client;
}
