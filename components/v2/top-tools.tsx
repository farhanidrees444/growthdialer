'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Bell, Bot, CircleHelp, Clock, CreditCard, Keyboard, LogOut, Mail, MessageSquare, PhoneMissed, RefreshCw, Search, UserRound, Voicemail, type LucideIcon } from 'lucide-react';
import { useNav } from '@/components/v2/nav-context';
import { useCallAlerts } from '@/components/v2/call-alert';
import { usePhone } from '@/components/v2/phone';
import { Menu, MenuItem } from '@/components/v2/controls';
import type { TodoKind } from '@/lib/v2/home-view';
import { NotificationBell } from '@/components/v2/bell';
import { createClient } from '@/lib/supabase/client';
import { resetAnalytics } from '@/lib/analytics/client';
import { useSupabaseSession } from '@/lib/supabase/hooks';

const initials = (name: string) => name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');

/** How each kind of waiting person is drawn and named, on Home and in the notifications. */
export const KIND: Record<TodoKind, { icon: LucideIcon; label: string }> = {
  message: { icon: Bot, label: 'Left a message with your receptionist' },
  callback: { icon: Clock, label: 'You promised a call' },
  voicemail: { icon: Voicemail, label: 'Left a voicemail' },
  missed: { icon: PhoneMissed, label: 'Called and got no answer' },
  text: { icon: MessageSquare, label: 'Sent you a text' },
};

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
      {!focus && <NotificationBell />}
      <Account />
    </div>
  );
}
