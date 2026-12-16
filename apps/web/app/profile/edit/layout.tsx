import React from 'react';
import { requireAuthOrDemoUser } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function ProfileEditLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAuthOrDemoUser('/profile/edit');
  return <>{children}</>;
}
