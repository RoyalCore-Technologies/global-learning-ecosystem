import React from 'react';
import { requireAuthOrDemoUser } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function CoursesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAuthOrDemoUser('/courses');
  return <>{children}</>;
}
