'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ChartColumn, Hash, History, House, Inbox, ListChecks, LogOut, Phone, Settings, Users, type LucideIcon,
} from 'lucide-react';
import { PhoneProvider } from '@/components/v2/phone';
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
      <div aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[13px] font-bold text-[var(--accent-text)]">
        {name ? initials(name) : ''}
      </div>
      <Link href="/v2/billing" className="min-w-0 flex-1 rounded-md no-underline hover:bg-white/5" style={{ color: 'var(--ink)' }}>
        <span className="block truncate text-[13px] font-semibold">{name || 'Your account'}</span>
        <span className="block truncate text-xs text-[var(--mute)]">{plan ?? (email && name !== email ? email : ' ')}</span>
      </Link>
      <button
        type="button"
        onClick={() => void signOut()}
        disabled={leaving}
        aria-label="Sign out"
        title="Sign out"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[var(--mute)] hover:bg-white/5 hover:text-white"
      >
        <LogOut size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

export function V2Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const waiting = useInboxWaiting();
  const reduce = useReducedMotion();
  return (
    <PhoneProvider>
    <div className="v2 flex flex-wrap">
      <nav
        aria-label="Main"
        className="flex w-full flex-col border-b border-[var(--line)] px-3 py-5 md:sticky md:top-0 md:h-screen md:w-60 md:self-start md:overflow-y-auto md:border-b-0 md:border-r"
        style={{ background: '#0d0d10' }}
      >
        <div className="flex items-center gap-2.5 px-3 pb-3">
          <div aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-[10px] text-[16px] font-extrabold text-white" style={{ background: 'linear-gradient(160deg, #8c7efa, #5b4be8)', boxShadow: '0 0 26px rgba(106,90,240,.75), inset 0 1px 0 rgba(255,255,255,.3)', fontFamily: 'var(--display)' }}>G</div>
          <div className="text-[17px] font-bold" style={{ fontFamily: 'var(--display)', letterSpacing: '-.02em' }}>GrowthDialer</div>
        </div>

        {GROUPS.map((group) => (
          <div key={group.title} className="mt-3">
            <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[.1em] text-[var(--sub)]">{group.title}</div>
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
              {group.items.map((item) => {
                const Icon = item.icon;
                if (!item.href) {
                  return (
                    <li key={item.label}>
                      <span aria-disabled="true" className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-[var(--mute)]">
                        <Icon size={18} aria-hidden="true" />
                        <span className="flex-1">{item.label}</span>
                        <span className="rounded-full border border-[var(--line)] px-2 py-0.5 text-[11px] font-semibold">Soon</span>
                      </span>
                    </li>
                  );
                }
                const active = item.href === '/v2' ? pathname === '/v2' : pathname.startsWith(item.href);
                const count = item.badge === 'inbox' ? waiting : 0;
                return (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={`relative flex min-h-11 items-center gap-2.5 rounded-[10px] px-3 text-sm no-underline transition-colors ${
                        active ? 'font-semibold text-white' : 'font-medium text-[var(--mute)] hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="v2-nav-active"
                          aria-hidden="true"
                          className="absolute inset-0 rounded-[10px]"
                          style={{ background: 'var(--accent-soft)', boxShadow: 'inset 2px 0 0 var(--accent-text), 0 0 24px -8px rgba(106,90,240,.9)' }}
                          transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 480, damping: 38 }}
                        />
                      )}
                      <Icon size={18} aria-hidden="true" className="relative" style={active ? { color: 'var(--accent-text)' } : undefined} />
                      <span className="relative flex-1">{item.label}</span>
                      {count > 0 && (
                        <span className="num relative rounded-full bg-[var(--accent)] px-2 py-0.5 text-[11px] font-bold text-white" aria-label={`${count} waiting for a call back`}>
                          {count > 99 ? '99+' : count}
                        </span>
                      )}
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
      <main className="v2-main min-w-0 flex-1 basis-[560px] px-5 py-8 md:px-10">
        <motion.div
          key={pathname}
          initial={reduce ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
        >
          {children}
        </motion.div>
      </main>
      <CallBar />
    </div>
    </PhoneProvider>
  );
}
