'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { PhoneProvider } from '@/components/v2/phone';
import { CallBar, LineStatus, QuickDial } from '@/components/v2/call-bar';

/** The 8 sidebar items. Pages not rebuilt yet open the current version. */
const NAV: Array<{ label: string; href: string }> = [
  { label: 'Home', href: '/v2' },
  { label: 'Dialer', href: '/v2/dialer' },
  { label: 'Inbox', href: '/v2/inbox' },
  { label: 'Leads', href: '/v2/leads' },
  { label: 'Sequences', href: '/sequences' },
  { label: 'Calls', href: '/v2/calls' },
  { label: 'Reports', href: '/v2/reports' },
  { label: 'Settings', href: '/v2/settings' },
];

export function V2Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <PhoneProvider>
    <div className="v2 flex flex-wrap">
      <nav
        aria-label="Main"
        className="flex w-full flex-col gap-0.5 border-b border-[var(--line)] bg-white px-3 py-5 md:sticky md:top-0 md:h-screen md:w-60 md:self-start md:overflow-y-auto md:border-b-0 md:border-r"
      >
        <div className="flex items-center gap-2.5 px-3 pb-4">
          <div aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent)] text-[15px] font-bold text-white">G</div>
          <div className="text-base font-bold">GrowthDialer</div>
        </div>
        {NAV.map((item) => {
          const active = item.href === '/v2' ? pathname === '/v2' : pathname.startsWith(item.href);
          return (
            <Link
              key={item.label}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-11 items-center rounded-lg px-3 text-sm no-underline ${
                active
                  ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                  : 'font-medium text-[var(--ink)] hover:bg-[var(--bg)]'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
        <div className="mt-4 border-t border-[var(--line)] pt-2">
          <LineStatus />
          <QuickDial />
        </div>
      </nav>
      <main className="min-w-0 flex-1 basis-[560px] px-5 py-7 md:px-9">{children}</main>
      <CallBar />
    </div>
    </PhoneProvider>
  );
}
