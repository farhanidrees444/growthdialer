import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getPlatformAdmin } from '@/lib/admin/access';
import DashboardShell from '@/app/(dashboard)/layout';

export const metadata: Metadata = {
  title: 'Founder',
  robots: { index: false, follow: false, nocache: true },
};

/**
 * Platform-admin area. Its own route group (not (dashboard)) so the admin
 * check runs here, before anything streams: non-admins and signed-out
 * visitors get a real 404 with no app chrome, the same as any unknown URL.
 * Admins get the normal signed-in shell.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await getPlatformAdmin();
  if (!admin) notFound();
  return <DashboardShell>{children}</DashboardShell>;
}
