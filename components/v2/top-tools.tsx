'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Bell, Bot, CircleHelp, Clock, CreditCard, Keyboard, LogOut, Mail, MessageSquare, PhoneMissed, RefreshCw, Search, UserRound, Voicemail, type LucideIcon } from 'lucide-react';
import { useNav } from '@/components/v2/nav-context';
import { useCallAlerts } from '@/components/v2/call-alert';
import { usePhone } from '@/components/v2/phone';
import { Menu, MenuItem } from '@/components/v2/controls';
import { PhoneNumber } from '@/components/v2/phone-number';
import { todayList, type Todo, type TodoKind } from '@/lib/v2/home-view';
import { createClient } from '@/lib/supabase/client';
import { resetAnalytics } from '@/lib/analytics/client';
import { useSupabaseSession } from '@/lib/supabase/hooks';

const initials = (name: string) => name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
const isNumber = (v: string) => /^\+\d{7,15}$/.test(v);

export function ago(iso: string): string {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const hr = Math.round(min / 60);
  return hr < 24 ? `${hr} hr ago` : `${Math.round(hr / 24)} d ago`;
}

/** How each kind of waiting person is drawn and named, on Home and in the notifications. */
export const KIND: Record<TodoKind, { icon: LucideIcon; label: string }> = {
  message: { icon: Bot, label: 'Left a message with your receptionist' },
  callback: { icon: Clock, label: 'You promised a call' },
  voicemail: { icon: Voicemail, label: 'Left a voicemail' },
  missed: { icon: PhoneMissed, label: 'Called and got no answer' },
  text: { icon: MessageSquare, label: 'Sent you a text' },
};

const SEEN = 'gd_v2_bell';
const readSeen = () => { try { return Number(localStorage.getItem(SEEN)) || 0; } catch { return 0; } };
const writeSeen = (n: number) => { try { localStorage.setItem(SEEN, String(n)); } catch { /* the dot shows again next time */ } };

interface Waiting { needsReply: Array<{ id: string; contact: string; type: string; at: string; note?: string | null; number?: string | null }>; callbacks: Array<{ id: string; name: string; company: string | null; due: string }> }

/** Who is waiting, in one list. The dot shows only for people who arrived since the list was last opened. */
function Notifications() {
  const router = useRouter();
  const { waiting } = useNav();
  const total = waiting.calls + waiting.texts;
  const [seen, setSeen] = useState(0);
  const [list, setList] = useState<Todo[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(0);
  useEffect(() => { queueMicrotask(() => setSeen(readSeen())); }, []);
  // When people are handled the count falls, and the next arrival must show again.
  useEffect(() => { if (waiting.known && total < seen) { writeSeen(total); queueMicrotask(() => setSeen(total)); } }, [total, seen, waiting.known]);

  const open = useCallback((on: boolean) => {
    if (!on) return;
    writeSeen(total); setSeen(total); setFailed(false); setNow(Date.now());
    void fetch('/api/v2/home', { credentials: 'same-origin', cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('failed'))))
      .then((d: Waiting) => setList(todayList({ waiting: d.needsReply ?? [], callbacks: d.callbacks ?? [], texts: [] }).slice(0, 6)))
      .catch(() => setFailed(true));
  }, [total]);

  const go = (t: Todo) => {
    if (t.kind === 'callback') router.push(`/v2/dialer?lead=${t.leadId}`);
    else { router.push(`/v2/inbox?call=${t.id}`); window.dispatchEvent(new CustomEvent('gd-inbox', { detail: t.id })); }
  };
  const fresh = waiting.known && total > seen;
  return (
    <Menu
      label={fresh ? `Notifications, ${total - seen} new` : 'Notifications'} width={340} onOpenChange={open}
      triggerClass="btn btn-icon btn-ghost tool" trigger={<><Bell size={18} aria-hidden="true" />{fresh && <i className="tool-dot" aria-hidden="true" />}</>}
    >
      <div className="menu-head"><b>Notifications</b></div>
      {failed ? <p className="note-empty">This list did not load. Close it and open it again.</p>
        : !list ? <p className="note-empty" aria-busy="true">Loading…</p>
          : list.length === 0 && waiting.texts === 0 ? <p className="note-empty">Nobody is waiting. Messages, missed calls, call backs and new texts show here.</p>
            : (
              <div className="menu-part">
                {waiting.texts > 0 && (
                  <MenuItem className="mi bell-row" onClick={() => router.push('/v2/texts')}>
                    <span className="note-pic" aria-hidden="true"><MessageSquare size={16} /></span>
                    <span className="note-text"><b>{waiting.texts === 1 ? '1 new text' : `${waiting.texts} new texts`}</b><small>Open Texts to reply</small></span>
                  </MenuItem>
                )}
                {list.map((t) => {
                  const Icon = KIND[t.kind].icon;
                  return (
                    <MenuItem key={t.key} className="mi bell-row" onClick={() => go(t)}>
                      <span className="note-pic" data-kind={t.kind} aria-hidden="true"><Icon size={16} /></span>
                      <span className="note-text"><b>{isNumber(t.who) ? <PhoneNumber value={t.who} /> : t.who}</b><small>{t.kind === 'callback' ? (new Date(t.at).getTime() < now ? 'Call back is overdue' : 'Call back due') : t.note ?? KIND[t.kind].label}</small></span>
                      <span className="note-when num">{t.kind === 'callback' ? new Date(t.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ago(t.at)}</span>
                    </MenuItem>
                  );
                })}
              </div>
            )}
      {list && waiting.calls > list.length && (
        <div className="menu-part"><MenuItem className="mi" onClick={() => router.push('/v2/inbox')}>See all {waiting.calls} in Inbox</MenuItem></div>
      )}
    </Menu>
  );
}

function Help() {
  const { openKeys, openSearch } = useNav();
  return (
    <Menu label="Help" width={248} triggerClass="btn btn-icon btn-ghost tool" trigger={<CircleHelp size={18} aria-hidden="true" />}>
      <MenuItem className="mi" onClick={openSearch}><Search size={17} aria-hidden="true" />Find anything<span className="hint"><kbd>Ctrl K</kbd></span></MenuItem>
      <MenuItem className="mi" onClick={openKeys}><Keyboard size={17} aria-hidden="true" />Keyboard shortcuts<span className="hint"><kbd>?</kbd></span></MenuItem>
      <div className="menu-part">
        <MenuItem className="mi" onClick={() => { window.location.href = 'mailto:hello@growthdialer.com'; }}><Mail size={17} aria-hidden="true" />Email support</MenuItem>
      </div>
    </Menu>
  );
}

function Account() {
  const router = useRouter();
  const { role, plan } = useNav();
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
  const line = phase === 'active' || phase === 'held' ? { text: 'On a call', color: 'var(--violet)' }
    : phase === 'dialing' || phase === 'ringing' ? { text: phase === 'ringing' ? 'Someone is calling' : 'Dialing', color: 'var(--violet)' }
      : !down ? { text: 'Phone line ready', color: '#12a150' } : { text: slow ? 'Connecting your line' : 'Phone line starting', color: '#d98a1c' };

  return (
    <Menu
      label={`Your account. ${line.text}`} width={272} triggerClass="tool-me"
      trigger={<span className="me-pic" aria-hidden="true">{name ? initials(name) : <UserRound size={16} />}<i style={{ background: line.color }} /></span>}
    >
      <div className="menu-head">
        <b>{name || 'Your account'}</b>{email && name !== email && <span>{email}</span>}
        <span className="me-line" role="status"><i style={{ background: line.color }} aria-hidden="true" />{line.text}{plan?.text ? <em>{plan.text}</em> : null}</span>
      </div>
      <div className="menu-part">
        <MenuItem className="mi" onClick={() => router.push('/v2/settings')}><UserRound size={17} aria-hidden="true" />Your profile</MenuItem>
        {role === 'admin' && <MenuItem className="mi" onClick={() => router.push('/v2/billing')}><CreditCard size={17} aria-hidden="true" />Plan and billing</MenuItem>}
        {alerts.permission !== 'unsupported' && alerts.permission !== 'granted' && <MenuItem className="mi" onClick={() => { if (alerts.permission === 'default') void alerts.ask(); else router.push('/v2/settings'); }}><Bell size={17} aria-hidden="true" />Turn on call notifications</MenuItem>}
        {down && <MenuItem className="mi" onClick={reconnect}><RefreshCw size={17} aria-hidden="true" />Reconnect my line</MenuItem>}
      </div>
      <div className="menu-part">
        <MenuItem className="mi" disabled={leaving} onClick={() => void signOut()}><LogOut size={17} aria-hidden="true" />{leaving ? 'Signing out…' : 'Sign out'}</MenuItem>
      </div>
    </Menu>
  );
}

/** The same three things at the top right of every page: help, who is waiting, and your account. Only the account stays during a call. */
export function TopTools() {
  const { focus } = useNav();
  return (
    <div className="tools">
      {!focus && <Help />}
      {!focus && <Notifications />}
      <Account />
    </div>
  );
}
