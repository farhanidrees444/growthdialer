'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { CircleArrowUp, Ellipsis, LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useHotkeys } from 'react-hotkeys-hook';
import { pagesFor, placesFor, findPage, type Feature, type PlaceId, type Role } from '@/lib/nav';
import { NavContext, type TrialNow, isTyping, markSequence, sequencePending } from '@/components/v2/nav-context';
import { CommandMenu, ShortcutSheet } from '@/components/v2/command-menu';
import { CallAlert } from '@/components/v2/call-alert';
import { PhoneProvider, usePhone } from '@/components/v2/phone';
import { CallBar } from '@/components/v2/call-bar';
import { LayerContext, Menu, MenuItem } from '@/components/v2/controls';
import { useSupabaseSession } from '@/lib/supabase/hooks';
import { analyticsEnabled, identifyUser, track, trackSignup } from '@/lib/analytics/client';
import { createClient } from '@/lib/supabase/client';
import { BrandMarkSvg, BrandWordmarkSvg } from '@/components/ui/brand-logo';
import { Tour } from '@/components/v2/tour';
import { OPEN, type Limits } from '@/lib/v2/plan';
import { pollWhileVisible } from '@/lib/v2/poll';

/** Callers waiting for a call back; refreshed every minute. */
function useInboxWaiting(): { calls: number; texts: number; known: boolean } {
  const [waiting, setWaiting] = useState({ calls: 0, texts: 0, known: false });
  useEffect(() => {
    let alive = true;
    const load = () => {
      void fetch('/api/v2/inbox-count', { credentials: 'same-origin' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { waiting?: number; texts?: number } | null) => { if (alive && typeof data?.waiting === 'number') setWaiting({ calls: Math.max(0, data.waiting - (data.texts ?? 0)), texts: data.texts ?? 0, known: true }); })
        .catch(() => undefined);
    };
    load();
    const rest = pollWhileVisible(load, 60_000);
    return () => { alive = false; rest(); };
  }, []);
  return waiting;
}

interface Plan { text: string; paid: boolean; daysLeft?: number }

/** What the account is on, in words that are true: a paid plan by name, the free trial, or no plan. Read again after Billing. */
function usePlan(onBilling: boolean, asked: number): Plan | null {
  const [plan, setPlan] = useState<Plan | null>(null);
  useEffect(() => {
    let alive = true;
    void fetch('/api/subscription/status', { credentials: 'same-origin', cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { active?: boolean; canManage?: boolean; plan?: string; accessGrandfathered?: boolean; billingEnabled?: boolean; trial?: { daysLeft: number; over: boolean; lapsed: boolean } | null } | null) => {
        if (!alive || !d) return;
        const free = Boolean(d.accessGrandfathered || d.billingEnabled === false || (d.trial && !d.trial.over));
        const paid = Boolean(d.active && d.canManage && d.plan);
        setPlan({
          paid,
          text: paid ? `${d.plan!.charAt(0).toUpperCase()}${d.plan!.slice(1)} plan` : free ? 'Trial' : d.trial?.lapsed ? 'Plan ended' : d.trial ? 'Trial ended' : 'No plan yet',
          daysLeft: !paid && d.trial && !d.trial.over ? d.trial.daysLeft : undefined,
        });
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [onBilling, asked]);
  return plan;
}

/** Counts a new account once, and each talk. Nothing about who was called. */
function Counting() {
  const user = useSupabaseSession()?.user;
  const { state } = usePhone();
  const phase = state.call?.phase, callId = phase === 'active' || phase === 'held' ? state.call?.id : null, incoming = state.call?.direction === 'incoming';
  const id = user?.id, made = user?.created_at, how = (user?.app_metadata?.provider as string | undefined) ?? 'email';
  useEffect(() => {
    if (!id || !analyticsEnabled()) return;
    identifyUser({ userId: id, signupAt: made, authMethod: how });
    // Someone who confirms their email first arrives here, not on the sign-up page.
    if (made && Date.now() - Date.parse(made) < 86_400_000) trackSignup(id, how);
  }, [id, made, how]);
  useEffect(() => { if (callId) track('call_connected', { direction: incoming ? 'inbound' : 'outbound' }); }, [callId, incoming]);
  return null;
}

/** Trial minutes change with every call. The length is known a moment after it ends, so ask twice. */
function AfterCall({ ask }: { ask: () => void }) {
  const { state } = usePhone();
  const talking = state.call?.phase === 'active' || state.call?.phase === 'held';
  const talked = useRef(false);
  useEffect(() => {
    if (talking) { talked.current = true; return undefined; }
    if (!talked.current) return undefined;
    talked.current = false;
    const timers = [3000, 12_000].map((ms) => window.setTimeout(ask, ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [talking, ask]);
  return null;
}

export function V2Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const waiting = useInboxWaiting();
  const [asked, setAsked] = useState(0);
  const askAgain = useCallback(() => setAsked((n) => n + 1), []);
  const plan = usePlan(pathname === '/v2/billing', asked);
  // The owner sees everything, a manager also sees the team, a rep sees what they need to call.
  // The role from last time is used until the answer comes, so the menu does not jump.
  const [team, setTeam] = useState<{ role: 'owner' | 'manager' | 'rep'; owner: string | null } | null>(null);
  const role: Role = !team || team.role === 'rep' ? 'rep' : team.role === 'manager' ? 'manager' : 'admin';
  useEffect(() => { queueMicrotask(() => { try { const last = localStorage.getItem('gd_v2_role'); if (last === 'owner' || last === 'manager') setTeam((t) => t ?? { role: last, owner: null }); } catch { /* waits for the answer */ } }); }, []);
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
  const [trial, setTrial] = useState<TrialNow | null>(null);
  useEffect(() => {
    let alive = true;
    void fetch('/api/v2/plan', { credentials: 'same-origin', cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { limits?: Limits; trial?: Omit<TrialNow, 'callsFrom'> & { lapsed: boolean }; callsFrom?: string | null; team?: { role: 'owner' | 'manager' | 'rep'; owner: string | null } } | null) => {
        if (!alive || !d?.limits) return;
        setLimits(d.limits);
        setTrial(d.trial && !d.trial.lapsed ? { ...d.trial, callsFrom: d.callsFrom ?? null } : null);
        if (d.team) { setTeam(d.team); try { localStorage.setItem('gd_v2_role', d.team.role); } catch { /* asked again next time */ } }
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [onBilling, asked]);
  const [open, setOpen] = useState(true);
  const [ready, setReady] = useState(false);
  const [focus, setFocus] = useState(false);
  const [search, setSearch] = useState(false);
  const [keys, setKeys] = useState(false);
  const [tour, setTour] = useState(false);
  const [tourAt, setTourAt] = useState<PlaceId | null>(null);
  const openTour = useCallback(() => setTour(true), []);
  const closeTour = useCallback(() => setTour(false), []);
  const [layer, setLayer] = useState<HTMLElement | null>(null);

  const places = placesFor(role, features);
  const here = findPage(pathname)?.place ?? null;

  const folded = focus || (!open && !tour);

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

  // Someone in a team is on the plan of its owner, so there is nothing for them to buy.
  const member: Plan | null = team && team.role !== 'owner' ? { text: team.owner ? `${team.owner.split(' ')[0]}’s team` : 'Your team', paid: true } : null;
  const shownPlan = member ?? plan;
  const nav = { role, openSearch: () => setSearch(true), openKeys: () => setKeys(true), openTour, setFocus, focus, features, limits, plan: shownPlan, trial, waiting, me: team };
  const groups = places.reduce<Array<{ name?: string; places: typeof places }>>((all, p) => {
    const last = all[all.length - 1];
    if (last && last.name === p.group) last.places.push(p); else all.push({ name: p.group, places: [p] });
    return all;
  }, []);
  const keyOf = (href: string) => pagesFor(role, features).find((p) => p.href === href)?.shortcut;
  const item = (p: (typeof places)[number]) => {
    const active = here === p.id;
    const count = p.id === 'inbox' ? waiting.calls : p.id === 'texts' ? waiting.texts : 0;
    return (
      <li key={p.id}>
        <Link href={p.href} aria-current={active ? 'page' : undefined} className="nav-item" data-tour-place={p.id} data-tour-on={tourAt === p.id || undefined}>
          {active && <motion.span layoutId="v2-nav-active" aria-hidden="true" className="nav-on" transition={{ type: 'spring', stiffness: 520, damping: 40 }} />}
          <p.icon size={17} aria-hidden="true" className="relative" />
          <span className="fold relative">{p.label}</span>
          {count > 0
            ? <span className="num nav-count" aria-label={p.id === 'texts' ? `${count} new texts` : `${count} waiting for a call back`}>{count > 99 ? '99+' : count}</span>
            : keyOf(p.href) && <span className="nav-key" aria-hidden="true">{keyOf(p.href)!.join(' ').toUpperCase()}</span>}
        </Link>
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
              <div className="side-list">
                {groups.map((g) => (
                  <section key={g.name ?? 'top'} aria-label={g.name}>
                    {g.name && <h2 className="side-group"><span className="fold">{g.name}</span></h2>}
                    <ul>{g.places.map(item)}</ul>
                  </section>
                ))}
              </div>
              <div className="side-foot">
                {team?.role === 'owner' && shownPlan && !shownPlan.paid && !focus && (
                  <Link href="/v2/billing" className="upgrade" aria-current={pathname === '/v2/billing' ? 'page' : undefined}>
                    <CircleArrowUp size={17} aria-hidden="true" /><span className="fold">{shownPlan.text === 'Trial' ? (shownPlan.daysLeft ? `Upgrade, ${shownPlan.daysLeft} ${shownPlan.daysLeft === 1 ? 'day' : 'days'} left` : 'Upgrade') : 'Choose a plan'}</span>
                  </Link>
                )}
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
              <MenuItem className="mi only-mobile" onClick={() => { void createClient().auth.signOut().finally(() => { window.location.href = '/login'; }); }}><LogOut size={17} aria-hidden="true" />Sign out</MenuItem>
              {team?.role === 'owner' && shownPlan && !shownPlan.paid && <MenuItem className="mi" onClick={() => router.push('/v2/billing')}><CircleArrowUp size={17} aria-hidden="true" />{shownPlan.text === 'Trial' ? 'Upgrade' : 'Choose a plan'}<span className="hint">{trial && !trial.over ? `${Math.max(0, trial.minutes - trial.usedMinutes)} min left` : shownPlan.text}</span></MenuItem>}
            </Menu>
          </nav>

          <CallAlert />
          <Counting />
          {trial && <AfterCall ask={askAgain} />}
          {pathname !== '/v2/dialer' && <CallBar />}
          <CommandMenu open={search} onClose={() => setSearch(false)} role={role} showKeys={() => setKeys(true)} />
          {!focus && <Tour open={tour} onClose={closeTour} places={places.map((p) => p.id)} onStop={setTourAt} />}
          <ShortcutSheet open={keys} onClose={() => setKeys(false)} role={role} />
        </div>
        </LayerContext.Provider>
      </NavContext.Provider>
    </PhoneProvider>
  );
}
