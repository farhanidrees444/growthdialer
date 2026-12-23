'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Bell, ChevronRight, ChevronsUpDown, CircleArrowUp, CreditCard, Ellipsis, Keyboard, LogOut, PanelLeftClose, PanelLeftOpen, RefreshCw, Search, UserRound } from 'lucide-react';
import { useHotkeys } from 'react-hotkeys-hook';
import { pagesFor, placesFor, findPage, type Feature, type Role } from '@/lib/nav';
import { NavContext, isTyping, markSequence, sendAct, sequencePending } from '@/components/v2/nav-context';
import { CommandMenu, ShortcutSheet } from '@/components/v2/command-menu';
import { CallAlert, useCallAlerts } from '@/components/v2/call-alert';
import { PhoneProvider, usePhone } from '@/components/v2/phone';
import { CallBar } from '@/components/v2/call-bar';
import { LayerContext, Menu, MenuItem } from '@/components/v2/controls';
import { createClient } from '@/lib/supabase/client';
import { resetAnalytics } from '@/lib/analytics/client';
import { useSupabaseSession } from '@/lib/supabase/hooks';
import { BrandMarkSvg, BrandWordmarkSvg } from '@/components/ui/brand-logo';
import { OPEN, type Limits } from '@/lib/v2/plan';

function initials(name: string): string {
  const parts = name.trim().split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

/** Callers waiting for a call back; refreshed every minute. */
function useInboxWaiting(): { calls: number; texts: number } {
  const [waiting, setWaiting] = useState({ calls: 0, texts: 0 });
  useEffect(() => {
    let alive = true;
    const load = () => {
      void fetch('/api/v2/inbox-count', { credentials: 'same-origin' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { waiting?: number; texts?: number } | null) => { if (alive && typeof data?.waiting === 'number') setWaiting({ calls: Math.max(0, data.waiting - (data.texts ?? 0)), texts: data.texts ?? 0 }); })
        .catch(() => undefined);
    };
    load();
    const timer = window.setInterval(load, 60_000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);
  return waiting;
}

interface Plan { text: string; paid: boolean; admin: boolean }

/** What the account is on, in words that are true: a paid plan by name, the free trial, or no plan. Read again after Billing. */
function usePlan(onBilling: boolean): Plan | null {
  const [plan, setPlan] = useState<Plan | null>(null);
  useEffect(() => {
    let alive = true;
    void fetch('/api/subscription/status', { credentials: 'same-origin', cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { active?: boolean; canManage?: boolean; plan?: string; accessGrandfathered?: boolean; billingEnabled?: boolean } | null) => {
        if (!alive || !d) return;
        const free = Boolean(d.accessGrandfathered || d.billingEnabled === false);
        const paid = Boolean(d.active && d.canManage && d.plan);
        setPlan({
          paid,
          text: paid ? `${d.plan!.charAt(0).toUpperCase()}${d.plan!.slice(1)} plan` : free ? 'Trial' : 'No plan yet',
          // Admins see billing and members. Until roles for managers exist, everyone else is a rep.
          admin: Boolean(d.canManage || free),
        });
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [onBilling]);
  return plan;
}

function Account({ plan, role, openKeys }: { plan: Plan | null; role: Role; openKeys: () => void }) {
  const router = useRouter();
  const { state, reconnect } = usePhone();
  const session = useSupabaseSession();
  const [leaving, setLeaving] = useState(false);
  const alerts = useCallAlerts();
  // A line that connects in a few seconds is not news. One that does not, is.
  const [slow, setSlow] = useState(false);
  const down = state.line !== 'ready';
  useEffect(() => {
    if (!down) return undefined;
    const timer = window.setTimeout(() => setSlow(true), 8000);
    return () => { window.clearTimeout(timer); setSlow(false); };
  }, [down]);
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
  const line = phase === 'active' || phase === 'held' ? { text: 'On a call', color: '#b8b0fb' }
    : phase === 'dialing' || phase === 'ringing' ? { text: phase === 'ringing' ? 'Someone is calling' : 'Dialing', color: '#b8b0fb' }
      : !down ? { text: null, color: '#34d399' } : { text: slow ? 'Connecting your line' : null, color: '#f2b25c' };

  return (
    <Menu
      label="Your account" side="top" align="start" width={272} triggerClass="account"
      trigger={(
        <>
          <span className="account-pic" aria-hidden="true">{name ? initials(name) : ''}<i style={{ background: line.color }} /></span>
          <span className="fold min-w-0 flex-1">
            <span className="account-name">{name || 'Your account'}</span>
            <span className="account-line" role="status">{line.text ?? plan?.text ?? ''}<span className="sr-only">{down ? '' : ', phone line ready'}</span></span>
          </span>
          <ChevronsUpDown size={15} aria-hidden="true" className="fold" />
        </>
      )}
    >
      <div className="menu-head"><b>{name || 'Your account'}</b>{email && name !== email && <span>{email}</span>}</div>
      <div className="menu-part">
        <MenuItem className="mi" onClick={() => router.push('/v2/settings')}><UserRound size={17} aria-hidden="true" />Your profile</MenuItem>
        {role === 'admin' && <MenuItem className="mi" onClick={() => router.push('/v2/billing')}><CreditCard size={17} aria-hidden="true" />Plan and billing<span className="hint">{plan?.text ?? ''}</span></MenuItem>}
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

export function V2Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const waiting = useInboxWaiting();
  const plan = usePlan(pathname === '/v2/billing');
  const role: Role = plan?.admin ? 'admin' : 'rep';
  // Pages that are open for this account only.
  const [features, setFeatures] = useState<Feature[]>([]);
  useEffect(() => {
    let alive = true;
    void fetch('/api/v2/settings', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { receptionist?: unknown } | null) => { if (alive && d?.receptionist) setFeatures(['receptionist']); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);
  const onBilling = pathname === '/v2/billing';
  const [limits, setLimits] = useState<Limits>(OPEN);
  useEffect(() => {
    let alive = true;
    void fetch('/api/v2/plan', { credentials: 'same-origin', cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { limits?: Limits } | null) => { if (alive && d?.limits) setLimits(d.limits); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [onBilling]);
  const [open, setOpen] = useState(true);
  const [ready, setReady] = useState(false);
  const [focus, setFocus] = useState(false);
  // A place shows what is in it while you are there; the arrow opens any other one, or closes this one.
  const [openSub, setOpenSub] = useState<string | null>(null);
  const [closedSub, setClosedSub] = useState<string | null>(null);
  // Moving to another page puts the menu back to its usual shape.
  useEffect(() => { queueMicrotask(() => { setOpenSub(null); setClosedSub(null); }); }, [pathname]);
  const [search, setSearch] = useState(false);
  const [keys, setKeys] = useState(false);
  const [layer, setLayer] = useState<HTMLElement | null>(null);

  const places = placesFor(role, features);
  const here = findPage(pathname)?.place ?? null;

  const folded = focus || !open;

  // The menu stays the way you left it.
  useEffect(() => {
    queueMicrotask(() => {
      try { if (localStorage.getItem('gd_v2_menu') === 'folded') setOpen(false); } catch { /* starts open */ }
      window.setTimeout(() => setReady(true), 60);
    });
  }, []);
  const toggleMenu = () => setOpen((v) => {
    try { localStorage.setItem('gd_v2_menu', v ? 'folded' : 'open'); } catch { /* not remembered */ }
    return !v;
  });
  useHotkeys('bracketleft', () => { if (!focus && !document.querySelector('[data-v2-modal]')) toggleMenu(); });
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
        const page = pagesFor(role, features).find((p) => p.shortcut?.[0] === 'g' && p.shortcut[1] === k);
        if (page) { e.preventDefault(); router.push(page.href); }
        return;
      }
      if (k === 'g') markSequence(true);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [role, features, router]);

  const nav = { role, openSearch: () => setSearch(true), openKeys: () => setKeys(true), setFocus, features, limits };
  const groups = places.reduce<Array<{ name?: string; places: typeof places }>>((all, p) => {
    const last = all[all.length - 1];
    if (last && last.name === p.group) last.places.push(p); else all.push({ name: p.group, places: [p] });
    return all;
  }, []);
  const keyOf = (href: string) => pagesFor(role, features).find((p) => p.href === href)?.shortcut;
  const item = (p: (typeof places)[number]) => {
    const active = here === p.id;
    const count = p.id === 'inbox' ? waiting.calls : p.id === 'texts' ? waiting.texts : 0;
    const sub = p.sub && p.sub.length > 1 ? p.sub : null;
    const shown = Boolean(sub) && (active ? closedSub !== p.id : openSub === p.id);
    return (
      <li key={p.id}>
        <div className="nav-line" data-sub={Boolean(sub)}>
          <Link href={p.href} aria-current={active ? 'page' : undefined} className="nav-item">
            {active && <motion.span layoutId="v2-nav-active" aria-hidden="true" className="nav-on" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
            <p.icon size={17} aria-hidden="true" className="relative" />
            <span className="fold relative">{p.label}</span>
            {count > 0
              ? <span className="num nav-count" aria-label={p.id === 'texts' ? `${count} new texts` : `${count} waiting for a call back`}>{count > 99 ? '99+' : count}</span>
              : !sub && keyOf(p.href) && <span className="nav-key" aria-hidden="true">{keyOf(p.href)!.join(' ').toUpperCase()}</span>}
          </Link>
          {sub && (
            <button type="button" className="fold nav-more" aria-expanded={shown} aria-label={`${shown ? 'Hide' : 'Show'} what is in ${p.label}`}
              onClick={() => { if (active) setClosedSub(shown ? p.id : null); else setOpenSub(shown ? null : p.id); }}>
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          )}
        </div>
        {sub && shown && (
          <ul className="nav-sub">
            {sub.map((l) => (
              <li key={l.label}>
                <Link href={l.href} className="fold" aria-current={!l.act && pathname === l.href ? 'page' : undefined} onClick={() => { if (l.act) sendAct(l.act); }}>{l.label}</Link>
              </li>
            ))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <PhoneProvider>
      <NavContext.Provider value={nav}>
        <LayerContext.Provider value={layer}>
        <div className="v2" ref={setLayer}>
          <div className="side" data-folded={folded} data-ready={ready}>
            <nav aria-label="Main" className="side-nav">
              <div className="brand">
                <BrandMarkSvg style={{ width: 28, height: 28 }} /><span className="fold"><BrandWordmarkSvg className="h-[15px]" /><span className="sr-only">GrowthDialer</span></span>
                {!focus && (
                  <button type="button" className="fold menu-btn" onClick={toggleMenu} aria-label={open ? 'Fold the menu' : 'Keep the menu open'} title={open ? 'Fold the menu  [' : 'Keep the menu open  ['}>
                    {open ? <PanelLeftClose size={17} aria-hidden="true" /> : <PanelLeftOpen size={17} aria-hidden="true" />}
                  </button>
                )}
              </div>
              <button type="button" className="find" onClick={() => setSearch(true)} aria-label="Search">
                <Search size={16} aria-hidden="true" /><span className="fold">Search</span><kbd className="fold">Ctrl K</kbd>
              </button>
              <div className="side-list">
                {groups.map((g) => (
                  <section key={g.name ?? 'top'} aria-label={g.name}>
                    {g.name && <h2 className="side-group"><span className="fold">{g.name}</span></h2>}
                    <ul>{g.places.map(item)}</ul>
                  </section>
                ))}
              </div>
              <div className="side-foot">
                {plan && !plan.paid && !focus && (
                  <Link href="/v2/billing" className="upgrade" aria-current={pathname === '/v2/billing' ? 'page' : undefined}>
                    <CircleArrowUp size={17} aria-hidden="true" /><span className="fold">{plan.text === 'Trial' ? 'Upgrade' : 'Choose a plan'}</span>
                  </Link>
                )}
                <Account plan={plan} role={role} openKeys={() => setKeys(true)} />
              </div>
            </nav>
          </div>

          <main className="panel"><div key={pathname} className="page-in">{children}</div></main>

          <nav aria-label="Main" className="bottom-nav">
            {places.filter((p) => !p.more).map((p) => (
              <Link key={p.id} href={p.href} aria-current={here === p.id ? 'page' : undefined}>
                <p.icon size={19} aria-hidden="true" />
                {p.label}
                {(p.id === 'inbox' ? waiting.calls : p.id === 'texts' ? waiting.texts : 0) > 0 && <span className="dot num" aria-label={p.id === 'texts' ? 'New texts' : 'Callers waiting'}>{Math.min(99, p.id === 'inbox' ? waiting.calls : waiting.texts)}</span>}
              </Link>
            ))}
            <Menu label="More pages" side="top" align="end" width={220} triggerClass="more" trigger={<><Ellipsis size={19} aria-hidden="true" />More</>}>
              {places.filter((p) => p.more).map((p) => <MenuItem key={p.id} className="mi" onClick={() => router.push(p.href)}><p.icon size={17} aria-hidden="true" />{p.label}</MenuItem>)}
              {plan && !plan.paid && <MenuItem className="mi" onClick={() => router.push('/v2/billing')}><CircleArrowUp size={17} aria-hidden="true" />{plan.text === 'Trial' ? 'Upgrade' : 'Choose a plan'}<span className="hint">{plan.text}</span></MenuItem>}
            </Menu>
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
