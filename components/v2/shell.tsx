'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import {
  ChartColumn, Hash, History, House, Inbox, ListChecks, LogOut, Phone, Settings, Users, type LucideIcon,
} from 'lucide-react';
import { PhoneProvider, usePhone } from '@/components/v2/phone';
import { CallBar, LineStatus } from '@/components/v2/call-bar';
import { createClient } from '@/lib/supabase/client';
import { resetAnalytics } from '@/lib/analytics/client';
import { useSupabaseSession } from '@/lib/supabase/hooks';

interface NavItem { label: string; href: string | null; icon: LucideIcon; badge?: 'inbox' }

/**
 * The menu follows the menu map in the product playbook: the product is
 * multi-channel (calls, SMS, WhatsApp, email), so names are not call-only.
 * `href: null` = planned, not built yet. Pages not rebuilt yet open the current version.
 */
const GROUPS: Array<{ title: string; items: NavItem[] }> = [
  { title: 'Work', items: [
    { label: 'Home', href: '/v2', icon: House },
    { label: 'Dialer', href: '/v2/dialer', icon: Phone },
    { label: 'Inbox', href: '/v2/inbox', icon: Inbox, badge: 'inbox' },
  ] },
  { title: 'People', items: [
    { label: 'Leads', href: '/v2/leads', icon: Users },
    { label: 'Sequences', href: null, icon: ListChecks },
  ] },
  { title: 'Results', items: [
    { label: 'Activity', href: '/v2/calls', icon: History },
    { label: 'Reports', href: '/v2/reports', icon: ChartColumn },
  ] },
  { title: 'Setup', items: [
    { label: 'Numbers', href: '/v2/numbers', icon: Hash },
    { label: 'Settings', href: '/v2/settings', icon: Settings },
  ] },
];

function initials(name: string): string {
  const parts = name.trim().split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

/** Callers waiting for a call back; refreshed every minute. */
function useInboxWaiting(): number {
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () => {
      void fetch('/api/v2/inbox-count', { credentials: 'same-origin' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { waiting?: number } | null) => { if (alive && typeof data?.waiting === 'number') setWaiting(data.waiting); })
        .catch(() => undefined);
    };
    load();
    const timer = window.setInterval(load, 60_000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);
  return waiting;
}

function Account() {
  const session = useSupabaseSession();
  const [leaving, setLeaving] = useState(false);
  const [plan, setPlan] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void fetch('/api/subscription/status', { credentials: 'same-origin', cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { active?: boolean; canManage?: boolean; plan?: string; accessGrandfathered?: boolean; billingEnabled?: boolean } | null) => {
        if (!alive || !d) return;
        // Say what is true: a paid plan by name, free early access, or no plan.
        if (d.active && d.canManage && d.plan) setPlan(`${d.plan.charAt(0).toUpperCase()}${d.plan.slice(1)} plan`);
        else if (d.accessGrandfathered || d.billingEnabled === false) setPlan('Early access');
        else setPlan('No plan yet');
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);
  const email = session?.user?.email ?? '';
  const name = (session?.user?.user_metadata?.full_name as string | undefined)?.trim() || email;

  const signOut = async () => {
    setLeaving(true);
    try {
      await createClient().auth.signOut();
      resetAnalytics();
    } finally {
      window.location.href = '/login';
    }
  };

  return (
    <div className="flex items-center gap-2.5 px-3 py-3">
      <div aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[13px] font-bold text-[var(--accent)]">
        {name ? initials(name) : ''}
      </div>
      <Link href="/v2/billing" className="min-w-0 flex-1 rounded-md no-underline hover:bg-[var(--bg)]" style={{ color: 'var(--ink)' }}>
        <span className="block truncate text-[13px] font-semibold">{name || 'Your account'}</span>
        <span className="block truncate text-xs text-[var(--mute)]">{plan ?? (email && name !== email ? email : ' ')}</span>
      </Link>
      <button
        type="button"
        onClick={() => void signOut()}
        disabled={leaving}
        aria-label="Sign out"
        title="Sign out"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--mute)] hover:bg-[var(--bg)] hover:text-[var(--ink)]"
      >
        <LogOut size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

/** The middle bar of the mark turns orange while a person is on the line. */
function LogoMark() {
  const { state } = usePhone();
  const onCall = state.call?.phase === 'active' || state.call?.phase === 'held';
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" style={{ strokeWidth: 0 }}>
      <rect width="26" height="26" rx="7" fill="#15181a" />
      <rect x="6" y="7" width="8" height="2.6" rx="1.3" fill="#fff" />
      <rect x="6" y="11.7" width="14" height="2.6" rx="1.3" fill={onCall ? '#ff5a1f' : '#fff'} style={{ transition: 'fill .2s' }} />
      <rect x="6" y="16.4" width="5" height="2.6" rx="1.3" fill="#fff" />
    </svg>
  );
}

export function V2Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const waiting = useInboxWaiting();
  return (
    <PhoneProvider>
    <div className="v2 flex flex-wrap">
      <nav aria-label="Main" className="side-nav flex w-full flex-col md:sticky md:top-0 md:h-screen md:w-[212px] md:self-start md:overflow-y-auto">
        <div className="flex items-center gap-2.5 px-2 pb-4 pt-1 text-[15px] font-[650]">
          <LogoMark />
          GrowthDialer
        </div>

        {GROUPS.map((group, gi) => (
          <div key={group.title} className={gi === 0 ? '' : 'mt-4'}>
            {gi > 0 && <div className="px-2.5 pb-1.5 text-[13px] text-[var(--mute)]">{group.title}</div>}
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
              {group.items.map((item) => {
                const Icon = item.icon;
                if (!item.href) {
                  return (
                    <li key={item.label}>
                      <span aria-disabled="true" className="nav-item" style={{ color: 'var(--mute)' }}>
                        <Icon size={17} aria-hidden="true" />
                        <span>{item.label}</span>
                        <span className="nav-count">Soon</span>
                      </span>
                    </li>
                  );
                }
                const active = item.href === '/v2' ? pathname === '/v2' : pathname.startsWith(item.href);
                const count = item.badge === 'inbox' ? waiting : 0;
                return (
                  <li key={item.label}>
                    <Link href={item.href} aria-current={active ? 'page' : undefined} className="nav-item">
                      {active && <motion.span layoutId="v2-nav-active" aria-hidden="true" className="nav-on" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
                      <Icon size={17} aria-hidden="true" className="relative" />
                      <span className="relative">{item.label}</span>
                      {count > 0 && <span className="num nav-count" aria-label={`${count} waiting for a call back`}>{count > 99 ? '99+' : count}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}

        <div className="mt-auto pt-4">
          <div className="border-t border-[var(--line)] pt-2">
            <LineStatus />
          </div>
          <div className="border-t border-[var(--line)]">
            <Account />
          </div>
        </div>
      </nav>
      <main className="panel min-w-0 flex-1 basis-[560px]"><div key={pathname} className="page-in">{children}</div></main>
      {pathname !== '/v2/dialer' && <CallBar />}
    </div>
    </PhoneProvider>
  );
}
