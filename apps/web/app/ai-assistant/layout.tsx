import React from 'react';
import { cookies } from 'next/headers';
import { requireAuthUser } from '@/lib/supabase/server';

// Protected AI learning assistant routes require runtime session authentication
export const dynamic = 'force-dynamic';

export default async function AiAssistantLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const isDemo =
    cookieStore.get('learnova_demo_active')?.value === 'true' ||
    process.env.NEXT_PUBLIC_DEMO_MODE === 'true';

  if (!isDemo) {
    const user = await requireAuthUser('/ai-assistant');
    if (!user) {
      throw new Error('Unauthenticated access to AI learning core');
    }
  }
  return <>{children}</>;
}
