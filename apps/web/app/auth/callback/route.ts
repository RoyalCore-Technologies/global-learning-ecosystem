import { NextResponse } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { getSupabaseServerClient } from '@/lib/supabase/server';
import { sanitizeRedirectUrl } from '@/lib/security/redirect';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;
  const authErrorParam = searchParams.get('error');
  const next = sanitizeRedirectUrl(searchParams.get('next'), '/dashboard');

  if (authErrorParam) {
    return NextResponse.redirect(`${origin}/auth/login?error=oauth_error`);
  }

  try {
    const supabase = await getSupabaseServerClient();

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(`${origin}${next}`);
      }
    }

    if (tokenHash && type) {
      const { error } = await supabase.auth.verifyOtp({
        type,
        token_hash: tokenHash,
      });
      if (!error) {
        if (type === 'recovery') {
          return NextResponse.redirect(`${origin}/auth/reset-password`);
        }
        return NextResponse.redirect(`${origin}${next}`);
      }
    }
  } catch (err) {
    console.error('[Learnova Auth Callback] Session verification failed:', err);
  }

  return NextResponse.redirect(`${origin}/auth/login?error=oauth_exchange_failed`);
}
