'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Keyboard, Menu, PanelLeftOpen, Search } from 'lucide-react';
import { BrandLogo } from '@/components/ui/brand-logo';
import { ThemeSwitch, useSiteTheme } from '@/components/theme/site-theme';
import { UserMenu } from './user-menu';
import { useMobileNav } from '@/contexts/mobile-nav-context';
import { cn } from '@/lib/utils';

/** Section → crumb label. Longest prefix wins. */
const ROUTE_TITLES: [prefix: string, title: string][] = [
  ['/dashboard/integrations', 'Integrations'],
  ['/dashboard', 'Dashboard'],
  ['/dialer', 'Dialer'],
  ['/incoming', 'Incoming'],
  ['/leads', 'Leads'],
  ['/sequences', 'Sequences'],
  ['/call-logs', 'Call logs'],
  ['/recordings', 'Recordings'],
  ['/analytics', 'Analytics'],
  ['/leaderboard', 'Leaderboard'],
  ['/coaching', 'Coaching'],
  ['/numbers', 'Phone numbers'],
  ['/my-numbers', 'Phone numbers'],
  ['/billing', 'Billing'],
  ['/pricing', 'Plans'],
  ['/settings', 'Settings'],
  ['/team', 'Team'],
  ['/workspace', 'Workspace'],
];

function resolveTitle(pathname: string): { title: string; isDetail: boolean } {
  const match = ROUTE_TITLES.find(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  if (!match) return { title: 'GrowthDialer', isDetail: false };
  const [prefix, title] = match;
  const rest = pathname.slice(prefix.length).replace(/^\//, '');
  return { title, isDetail: rest.length > 0 && prefix !== '/dashboard/integrations' };
}

function openCommandPalette() {
  window.dispatchEvent(new CustomEvent('gd:open-command'));
}

function openShortcuts() {
  window.dispatchEvent(new CustomEvent('gd:open-shortcuts'));
}

export function TopHeader({
  isSidebarCollapsed = false,
  onSidebarCollapseToggle,
}: {
  isSidebarCollapsed?: boolean;
  onSidebarCollapseToggle?: () => void;
}) {
  const pathname = usePathname();
  const { toggle } = useMobileNav();
  const { isDark } = useSiteTheme();
  const { title, isDetail } = resolveTitle(pathname);
  const [isMac, setIsMac] = useState(false);
  useEffect(() => {
    // Platform is only knowable on the client; default to Ctrl for SSR.
    queueMicrotask(() => setIsMac(/Mac|iPhone|iPad/.test(navigator.userAgent)));
  }, []);

  const iconBtn =
    'flex h-8 w-8 shrink-0 items-center justify-center rounded-gd-md text-gd-fg-subtle outline-none transition-colors hover:bg-gd-hover hover:text-gd-fg focus-visible:shadow-[var(--gd-ring)]';

  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center gap-3 border-b border-gd-line bg-gd-canvas/90 px-3 backdrop-blur-md sm:px-5">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <button type="button" onClick={toggle} aria-label="Open navigation" className={cn(iconBtn, 'h-10 w-10 lg:hidden')}>
          <Menu className="h-[18px] w-[18px]" />
        </button>
        <BrandLogo
          href="/dashboard"
          size="xs"
          variant={isDark ? 'icon-dark' : 'icon-light'}
          wordmarkTone={isDark ? 'onDark' : 'onLight'}
          priority
          className="shrink-0 lg:hidden"
        />
        {isSidebarCollapsed && onSidebarCollapseToggle && (
          <button
            type="button"
            onClick={onSidebarCollapseToggle}
            aria-label="Expand sidebar"
            className={cn(iconBtn, 'hidden lg:flex')}
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        )}
        <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-[13px] lg:flex">
          <span className={cn('truncate font-medium', isDetail ? 'text-gd-fg-subtle' : 'text-gd-fg')}>{title}</span>
          {isDetail && (
            <>
              <span className="text-gd-fg-subtle" aria-hidden>/</span>
              <span className="truncate font-medium text-gd-fg">Details</span>
            </>
          )}
        </nav>
      </div>

      <button
        type="button"
        onClick={openCommandPalette}
        aria-label="Search and run commands"
        aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
        className="group hidden h-8 w-[min(340px,32vw)] items-center gap-2 rounded-gd-md border border-gd-line bg-gd-panel px-2.5 text-[13px] text-gd-fg-subtle shadow-gd-1 outline-none transition-colors hover:border-gd-line-strong hover:text-gd-fg-muted focus-visible:shadow-[var(--gd-ring)] md:flex"
      >
        <Search className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="flex-1 truncate text-left">Search leads, pages, actions</span>
        <kbd className="hidden shrink-0 items-center gap-0.5 rounded-gd-sm border border-gd-line bg-gd-raised px-1.5 py-px font-sans text-[11px] font-medium text-gd-fg-subtle lg:inline-flex">
          {isMac ? '⌘' : 'Ctrl'} K
        </kbd>
      </button>

      <div className="flex flex-1 items-center justify-end gap-1">
        <button type="button" onClick={openCommandPalette} aria-label="Search" className={cn(iconBtn, 'h-10 w-10 md:hidden')}>
          <Search className="h-4 w-4" />
        </button>
        <button type="button" onClick={openShortcuts} aria-label="Keyboard shortcuts" title="Keyboard shortcuts  ?" className={cn(iconBtn, 'hidden md:flex')}>
          <Keyboard className="h-4 w-4" />
        </button>
        <ThemeSwitch className="mx-1.5" />
        <UserMenu placement="header" />
      </div>
    </header>
  );
}
