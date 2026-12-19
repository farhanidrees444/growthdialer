import { Suspense } from 'react';
import type { Metadata } from 'next';
import { SiteTheme } from '@/components/theme/site-theme';
import { AdminHeader } from '@/components/admin/admin-header';
import { ShellStrips, ShellStripsSkeleton } from '@/components/admin/shell-strips';
import { requireAdminPage } from '@/lib/admin/guard';
import '@/app/(dashboard)/app-theme.css';

export const metadata: Metadata = {
  title: { default: 'Admin', template: '%s · Admin' },
  robots: { index: false, follow: false, nocache: true },
};

function appUrl(): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || '').trim().replace(/\/+$/, '');
  // On admin.growthdialer.com a relative /dashboard would be rewritten into the panel.
  return base ? `${base}/dashboard` : '/dashboard';
}

/**
 * GrowthDialer Admin — the founder control panel.
 *
 * Its own route group (not (dashboard)) so the admin check runs here before
 * anything streams: non-admins and signed-out visitors get a real 404 with
 * no chrome. Served at /admin on the app host and at the root of
 * admin.growthdialer.com (proxy.ts rewrites admin.* paths to /admin/*).
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdminPage();
  const sha = process.env.VERCEL_GIT_COMMIT_SHA ?? null;

  return (
    <SiteTheme className="app-root" syncDocument>
      <div className="min-h-[100dvh] bg-gd-canvas text-gd-fg">
        <AdminHeader
          deploy={{
            env: process.env.VERCEL_ENV ?? null,
            sha,
            ref: process.env.VERCEL_GIT_COMMIT_REF ?? null,
            builtAt: process.env.GD_BUILD_TIME ?? null,
          }}
          adminEmail={admin.email ?? ''}
          appUrl={appUrl()}
        />
        <Suspense fallback={<ShellStripsSkeleton />}>
          <ShellStrips />
        </Suspense>
        {children}
      </div>
    </SiteTheme>
  );
}
