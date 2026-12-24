'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Bell, Bot, CalendarCheck, CircleHelp, Compass, Clock, CreditCard, Keyboard, LogOut, Mail, MessageSquare, PhoneMissed, RefreshCw, Search, UserRound, Voicemail, type LucideIcon } from 'lucide-react';
import { PhoneNumber } from '@/components/v2/phone-number';
import { useNav, type TrialNow } from '@/components/v2/nav-context';
import { useCallAlerts } from '@/components/v2/call-alert';
import { usePhone } from '@/components/v2/phone';
import { Menu, MenuItem } from '@/components/v2/controls';
import type { TodoKind } from '@/lib/v2/home-view';
import { NotificationBell } from '@/components/v2/bell';
import { Avatar } from '@/components/v2/ui';
import { ownName, pictureOf } from '@/lib/v2/person';
import { TRIAL_DAYS } from '@/lib/v2/trial';
import { createClient } from '@/lib/supabase/client';
import { resetAnalytics } from '@/lib/analytics/client';
import { useSupabaseSession } from '@/lib/supabase/hooks';

const initials = (name: string) => name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');

/** How each kind of waiting person is drawn and named, on Home and in the notifications. */
export const KIND: Record<TodoKind, { icon: LucideIcon; label: string }> = {
  message: { icon: Bot, label: 'Left a message with your receptionist' },
  meeting: { icon: CalendarCheck, label: 'Meeting' },
  callback: { icon: Clock, label: 'You promised a call' },
  voicemail: { icon: Voicemail, label: 'Left a voicemail' },
  missed: { icon: PhoneMissed, label: 'Called and got no answer' },
  text: { icon: MessageSquare, label: 'Sent you a text' },
};

function Help() {
  const { openKeys, openSearch, openTour } = useNav();
  return (
    <Menu label="Help" width={248} triggerClass="btn btn-icon btn-ghost tool" trigger={<CircleHelp size={18} aria-hidden="true" />}>
      <MenuItem className="mi" onClick={openSearch}><Search size={17} aria-hidden="true" />Find anything<span className="hint"><kbd>Ctrl K</kbd></span></MenuItem>
      <MenuItem className="mi" onClick={openKeys}><Keyboard size={17} aria-hidden="true" />Keyboard shortcuts<span className="hint"><kbd>?</kbd></span></MenuItem>
      <MenuItem className="mi tour-item" onClick={openTour}><Compass size={17} aria-hidden="true" />Take the tour</MenuItem>
      <div className="menu-part">
        <MenuItem className="mi" onClick={() => { window.location.href = 'mailto:hello@growthdialer.com'; }}><Mail size={17} aria-hidden="true" />Email support</MenuItem>
      </div>
    </Menu>
  );
}

const minutesLeft = (t: TrialNow) => Math.max(0, t.minutes - t.usedMinutes);
const TrialBar = ({ trial }: { trial: TrialNow }) => <span className="use-meter" aria-hidden="true"><span style={{ width: `${(minutesLeft(trial) / trial.minutes) * 100}%` }} /></span>;

/** What is left of the free trial, always in sight. The days are on the Upgrade button in the menu. */
function TrialLeft() {
  const { trial, role } = useNav();
  if (!trial) return null;
  const inside = trial.over ? <b>Trial ended</b> : <><span><b className="num">{minutesLeft(trial)}</b><span className="wide"> of {trial.minutes}</span> min left</span><TrialBar trial={trial} /></>;
  return role === 'admin' ? <Link href="/v2/billing" className="tool-trial" data-over={trial.over} title="Your free trial">{inside}</Link> : <span className="tool-trial" data-over={trial.over}>{inside}</span>;
}

const READY = 'Phone line ready';

function Account() {
  const router = useRouter();
  const { role, plan, trial } = useNav();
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
  const name = ownName(session?.user) || email, picture = pictureOf(session?.user);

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
      : !down ? { text: READY, color: '#12a150' } : { text: slow ? 'Connecting your line' : 'Phone line starting', color: '#d98a1c' };

  const face = (size: number) => <span className="me-pic" style={{ width: size, height: size, fontSize: size * 0.375 }} aria-hidden="true">{picture ? <Avatar name={name} src={picture} size={size} /> : name ? initials(name) : <UserRound size={size / 2} />}<i style={{ background: line.color }} /></span>;

  return (
    <Menu
      label={`Your account. ${line.text}`} width={272} triggerClass="tool-me"
      trigger={face(32)}
    >
      <div className="menu-head">
        {face(44)}
        <div className="min-w-0"><b>{name || 'Your account'}{plan?.text ? <em>{plan.text}</em> : null}</b>{email && name !== email && <span>{email}</span>}
          {/* A line that works is not news: the green dot says it. */}
          {line.text !== READY && <span className="me-line" role="status">{line.text}</span>}</div>
      </div>
      {trial && (
        <div className="menu-part menu-trial">
          {trial.over ? <p>{trial.why === 'minutes' ? `Your ${trial.minutes} trial minutes are used.` : 'Your trial week is over.'} Choose a plan to keep calling.</p> : (
            <>
              <div><span>Minutes left</span><b className="num">{minutesLeft(trial)} of {trial.minutes}</b></div>
              <TrialBar trial={trial} />
              <div><span>Days left</span><b className="num">{trial.daysLeft} of {TRIAL_DAYS}</b></div>
              {trial.callsFrom && <div><span>You call from</span><PhoneNumber value={trial.callsFrom} /></div>}
            </>
          )}
        </div>
      )}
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
      {!focus && <TrialLeft />}
      {!focus && <Help />}
      {!focus && <NotificationBell />}
      <Account />
    </div>
  );
}
