import React from 'react';
import { requireAuthOrDemoUser } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function NotificationsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAuthOrDemoUser('/notifications');
  return <>{children}</>;
}
