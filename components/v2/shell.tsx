'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Bell, ChevronsUpDown, CreditCard, Keyboard, LogOut, RefreshCw, Search, UserRound } from 'lucide-react';
import { useHotkeys } from 'react-hotkeys-hook';
import { pagesFor, placesFor, findPage, type Role } from '@/lib/nav';
import { NavContext, isTyping, markSequence, sequencePending } from '@/components/v2/nav-context';
import { CommandMenu, ShortcutSheet } from '@/components/v2/command-menu';
import { CallAlert, useCallAlerts } from '@/components/v2/call-alert';
import { PhoneProvider, usePhone } from '@/components/v2/phone';
import { CallBar } from '@/components/v2/call-bar';
import { LayerContext, Menu, MenuItem } from '@/components/v2/controls';
import { createClient } from '@/lib/supabase/client';
import { resetAnalytics } from '@/lib/analytics/client';
import { useSupabaseSession } from '@/lib/supabase/hooks';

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

function Account({ onRole, role, openKeys }: { onRole: (role: Role) => void; role: Role; openKeys: () => void }) {
  const router = useRouter();
  const { state, reconnect } = usePhone();
  const session = useSupabaseSession();
  const [leaving, setLeaving] = useState(false);
  const alerts = useCallAlerts();
  const [plan, setPlan] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void fetch('/api/subscription/status', { credentials: 'same-origin', cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { active?: boolean; canManage?: boolean; plan?: string; accessGrandfathered?: boolean; billingEnabled?: boolean } | null) => {
        if (!alive || !d) return;
        // Admins see billing and members. Until roles for managers exist, everyone else is a rep.
        if (d.canManage || d.accessGrandfathered || d.billingEnabled === false) onRole('admin');
        // Say what is true: a paid plan by name, free early access, or no plan.
        if (d.active && d.canManage && d.plan) setPlan(`${d.plan.charAt(0).toUpperCase()}${d.plan.slice(1)} plan`);
        else if (d.accessGrandfathered || d.billingEnabled === false) setPlan('Early access');
        else setPlan('No plan yet');
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [onRole]);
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

  const phase = state.call?.phase;
  const line = phase === 'active' || phase === 'held' ? { text: 'On a call', color: '#c4b5fd' }
    : phase === 'dialing' || phase === 'ringing' ? { text: phase === 'ringing' ? 'Someone is calling' : 'Dialing', color: '#c4b5fd' }
      : state.line === 'ready' ? { text: 'Line ready', color: '#34d399' } : { text: 'Connecting your line', color: '#f2b25c' };

  return (
    <Menu
      label="Your account" side="top" align="start" width={272} triggerClass="account"
      trigger={(
        <>
          <span className="account-pic" aria-hidden="true">{name ? initials(name) : ''}</span>
          <span className="min-w-0 flex-1">
            <span className="account-name">{name || 'Your account'}</span>
            <span className="account-line" role="status"><i style={{ background: line.color }} aria-hidden="true" />{line.text}</span>
          </span>
          <ChevronsUpDown size={15} aria-hidden="true" />
        </>
      )}
    >
      <div className="menu-head"><b>{name || 'Your account'}</b>{email && name !== email && <span>{email}</span>}</div>
      <div className="menu-part">
        <MenuItem className="mi" onClick={() => router.push('/v2/settings')}><UserRound size={17} aria-hidden="true" />Your profile</MenuItem>
        {role === 'admin' && <MenuItem className="mi" onClick={() => router.push('/v2/billing')}><CreditCard size={17} aria-hidden="true" />Plan and billing<span className="hint">{plan ?? ''}</span></MenuItem>}
        {alerts.permission !== 'unsupported' && <MenuItem className="mi" onClick={() => { if (alerts.permission === 'default') void alerts.ask(); else router.push('/v2/settings'); }}><Bell size={17} aria-hidden="true" />Call notifications<span className="hint">{alerts.permission === 'granted' ? 'On' : 'Off'}</span></MenuItem>}
        {state.line !== 'ready' && <MenuItem className="mi" onClick={reconnect}><RefreshCw size={17} aria-hidden="true" />Reconnect my line</MenuItem>}
      </div>
      <div className="menu-part">
        <MenuItem className="mi" onClick={openKeys}><Keyboard size={17} aria-hidden="true" />Keyboard shortcuts<span className="hint"><kbd>?</kbd></span></MenuItem>
      </div>
      <div className="menu-part">
        <MenuItem className="mi" disabled={leaving} onClick={() => void signOut()}><LogOut size={17} aria-hidden="true" />{leaving ? 'Signing out…' : 'Sign out'}</MenuItem>
      </div>
    </Menu>
  );
}

/** The middle bar of the mark turns lavender while a person is on the line. */
function LogoMark() {
  const { state } = usePhone();
  const onCall = state.call?.phase === 'active' || state.call?.phase === 'held';
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" style={{ strokeWidth: 0 }}>
      <rect width="26" height="26" rx="7" fill="#6d28d9" />
      <rect x="6" y="7" width="8" height="2.6" rx="1.3" fill="#fff" />
      <rect x="6" y="11.7" width="14" height="2.6" rx="1.3" fill={onCall ? '#c4b5fd' : '#fff'} style={{ transition: 'fill .2s' }} />
      <rect x="6" y="16.4" width="5" height="2.6" rx="1.3" fill="#fff" />
    </svg>
  );
}

export function V2Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const waiting = useInboxWaiting();
  const [role, setRole] = useState<Role>('rep');
  const [search, setSearch] = useState(false);
  const [keys, setKeys] = useState(false);
  const [layer, setLayer] = useState<HTMLElement | null>(null);

  const places = placesFor(role);
  const here = findPage(pathname)?.place ?? null;

  useHotkeys('mod+k', (e) => { e.preventDefault(); setKeys(false); setSearch((v) => !v); }, { enableOnFormTags: true });
  useHotkeys('shift+slash', () => { if (!search) setKeys((v) => !v); }, { useKey: true });

  // Two-key page shortcuts from the registry: G, then the page's letter.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || document.querySelector('[data-v2-modal]')) return;
      const k = e.key.toLowerCase();
      if (sequencePending()) {
        markSequence(false);
        // The second key belongs to the shortcut, so no page-level key (mute, end call) fires from it.
        e.stopImmediatePropagation();
        const page = pagesFor(role).find((p) => p.shortcut?.[0] === 'g' && p.shortcut[1] === k);
        if (page) { e.preventDefault(); router.push(page.href); }
        return;
      }
      if (k === 'g') markSequence(true);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [role, router]);

  const nav = { role, openSearch: () => setSearch(true), openKeys: () => setKeys(true) };
  const top = places.filter((p) => !p.bottom);
  const bottom = places.filter((p) => p.bottom);
  const item = (p: (typeof places)[number]) => {
    const active = here === p.id;
    const count = p.id === 'inbox' ? waiting : 0;
    return (
      <li key={p.id}>
        <Link href={p.href} aria-current={active ? 'page' : undefined} className="nav-item">
          {active && <motion.span layoutId="v2-nav-active" aria-hidden="true" className="nav-on" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
          <p.icon size={17} aria-hidden="true" className="relative" />
          <span className="relative">{p.label}</span>
          {count > 0 && <span className="num nav-count" aria-label={`${count} waiting for a call back`}>{count > 99 ? '99+' : count}</span>}
        </Link>
      </li>
    );
  };

  return (
    <PhoneProvider>
      <NavContext.Provider value={nav}>
        <LayerContext.Provider value={layer}>
        <div className="v2" ref={setLayer}>
          <nav aria-label="Main" className="side-nav">
            <div className="brand"><LogoMark />GrowthDialer</div>
            <button type="button" className="find" onClick={() => setSearch(true)}>
              <Search size={15} aria-hidden="true" />Search<kbd>Ctrl K</kbd>
            </button>
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0">{top.map(item)}</ul>
            <div className="mt-auto pt-4">
              <ul className="m-0 flex list-none flex-col gap-0.5 p-0 pb-2">{bottom.map(item)}</ul>
              <div className="side-foot"><Account onRole={setRole} role={role} openKeys={() => setKeys(true)} /></div>
            </div>
          </nav>

          <main className="panel"><div key={pathname} className="page-in">{children}</div></main>

          <nav aria-label="Main" className="bottom-nav">
            {places.map((p) => (
              <Link key={p.id} href={p.href} aria-current={here === p.id ? 'page' : undefined}>
                <p.icon size={19} aria-hidden="true" />
                {p.label}
                {p.id === 'inbox' && waiting > 0 && <span className="dot num" aria-label={`${waiting} waiting`}>{waiting > 99 ? '99+' : waiting}</span>}
              </Link>
            ))}
          </nav>

          <CallAlert />
          {pathname !== '/v2/dialer' && <CallBar />}
          <CommandMenu open={search} onClose={() => setSearch(false)} role={role} showKeys={() => setKeys(true)} />
          <ShortcutSheet open={keys} onClose={() => setKeys(false)} role={role} />
        </div>
        </LayerContext.Provider>
      </NavContext.Provider>
    </PhoneProvider>
  );
}
