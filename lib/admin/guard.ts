import { cache } from 'react';
import { notFound } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { getPlatformAdmin } from '@/lib/admin/access';

/**
 * For admin pages: the platform admin, or a real 404. Layouts and pages
 * render in parallel, so every page checks too (memoised per request, so
 * the layout's check and the page's check cost one auth lookup).
 */
export const requireAdminPage = cache(async (): Promise<User> => {
  const admin = await getPlatformAdmin();
  if (!admin) notFound();
  return admin;
});
