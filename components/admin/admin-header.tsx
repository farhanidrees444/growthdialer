'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import { ThemeSwitch } from '@/components/theme/site-theme';
import { CommandSearch } from '@/components/admin/command-search';
import { AddReminderButton } from '@/components/admin/reminder-controls';
import { ADMIN_SECTIONS, activeSection } from '@/lib/admin/sections';
import { cn } from '@/lib/utils';

export interface DeployInfo {
  env: string | null;
  sha: string | null;
  ref: string | null;
  builtAt: string | null;
}

function builtAgo(iso: string | null): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }) + ' UTC';
}

/** Sticky admin header: brand, deploy chip, search, add reminder, theme; section nav below. */
export function AdminHeader({ deploy, adminEmail, appUrl }: { deploy: DeployInfo; adminEmail: string; appUrl: string }) {
  const pathname = usePathname() ?? '/admin';
  const active = activeSection(pathname);
  const built = builtAgo(deploy.builtAt);
  const envTone =
    deploy.env === 'production' ? 'bg-gd-success' : deploy.env === 'preview' ? 'bg-gd-warn' : 'bg-gd-fg-subtle';

  return (
    <header className="sticky top-0 z-40 border-b border-gd-line bg-gd-canvas/85 backdrop-blur-md supports-[backdrop-filter]:bg-gd-canvas/70">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-3 px-4 lg:px-8">
        <Link href="/admin" className="flex shrink-0 items-center gap-2 rounded-gd-md outline-none focus-visible:shadow-[var(--gd-ring)]">
          <span className="flex h-7 w-7 items-center justify-center rounded-gd-md bg-gd-accent text-gd-accent-fg shadow-gd-1">
            <ShieldCheck className="h-4 w-4" aria-hidden />
          </span>
          <span className="hidden font-display text-[15px] font-semibold tracking-[-0.01em] text-gd-fg sm:inline">
            GrowthDialer <span className="text-gd-fg-subtle">Admin</span>
          </span>
        </Link>

        <div
          className="hidden items-center gap-1.5 rounded-full border border-gd-line bg-gd-panel px-2.5 py-1 text-[11.5px] text-gd-fg-muted lg:flex"
          title={[deploy.env && `env ${deploy.env}`, deploy.ref && `branch ${deploy.ref}`, deploy.sha && `commit ${deploy.sha}`, built && `built ${built}`]
            .filter(Boolean)
            .join(' · ') || 'Local build'}
        >
          <span className={cn('h-1.5 w-1.5 rounded-full', envTone)} aria-hidden />
          <span className="font-medium text-gd-fg">{deploy.env ?? 'local'}</span>
          {deploy.sha && <code className="font-mono text-[11px]">{deploy.sha.slice(0, 7)}</code>}
          {built && <span className="text-gd-fg-subtle">· built {built}</span>}
        </div>

        <div className="ml-auto flex items-center gap-2">
          <CommandSearch />
          <AddReminderButton />
          <a
            href={appUrl}
            className="hidden h-8 items-center gap-1.5 rounded-gd-md border border-gd-line px-2.5 text-[12.5px] text-gd-fg-muted outline-none transition-colors hover:bg-gd-hover hover:text-gd-fg focus-visible:shadow-[var(--gd-ring)] md:inline-flex"
            title={`Signed in as ${adminEmail}`}
          >
            App <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
          <ThemeSwitch />
        </div>
      </div>

      <nav aria-label="Admin sections" className="mx-auto max-w-[1400px] px-2 lg:px-6">
        <ul className="no-scrollbar -mb-px flex gap-0.5 overflow-x-auto">
          {ADMIN_SECTIONS.map((s) => {
            const isActive = active === s.href;
            return (
              <li key={s.href} className="shrink-0">
                <Link
                  href={s.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'relative inline-flex h-10 items-center px-2.5 text-[13px] font-medium outline-none transition-colors focus-visible:shadow-[var(--gd-ring)]',
                    isActive ? 'text-gd-fg' : 'text-gd-fg-subtle hover:text-gd-fg',
                  )}
                >
                  <span className="xl:hidden">{s.short ?? s.label}</span>
                  <span className="hidden xl:inline">{s.label}</span>
                  {isActive && <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-gd-accent" aria-hidden />}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
