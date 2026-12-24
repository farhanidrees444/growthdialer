'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Bell, Bot, Check, ChevronRight, Clock, ListChecks, MessageSquare, PhoneMissed, Tag, UserRoundPlus, UsersRound, Voicemail, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { ago } from '@/components/v2/ago';
import { Pop } from '@/components/v2/controls';
import { useNav } from '@/components/v2/nav-context';
import { PhoneNumber } from '@/components/v2/phone-number';
import { Pic } from '@/components/v2/pic';
import { readSkipped } from '@/components/v2/results';
import { ResultPick } from '@/components/v2/when-field';
import { countNew, type BellEvent, type EventKind, type Task } from '@/lib/v2/bell';
import { formatDuration } from '@/lib/v2/call-view';
import { phoneInfo } from '@/lib/v2/phone-info';

const SEEN = 'gd_v2_bell_at';
const readSeen = () => { try { return Number(localStorage.getItem(SEEN)) || 0; } catch { return 0; } };
const writeSeen = (n: number) => { try { localStorage.setItem(SEEN, String(n)); } catch { /* the dot shows again next time */ } };
const isNumber = (v: string) => /^\+\d{7,15}$/.test(v);
const Who = ({ name }: { name: string }) => (isNumber(name) ? <PhoneNumber value={name} /> : <>{name}</>);

const EVENT: Record<EventKind, { icon: LucideIcon; text: string }> = {
  missed: { icon: PhoneMissed, text: 'Called and got no answer' }, voicemail: { icon: Voicemail, text: 'Left a voicemail' }, message: { icon: Bot, text: 'Spoke with your receptionist' },
  text: { icon: MessageSquare, text: 'Sent you a text' }, joined: { icon: UserRoundPlus, text: 'Joined your team' }, leads: { icon: UsersRound, text: 'Handed you leads' },
};
/** In a sentence a number is only a number, without its flag. */
const named = (who: string) => (isNumber(who) ? phoneInfo(who).text : who);
const VIA = { message: 'Left a message with your receptionist', voicemail: 'Left a voicemail', missed: 'Called and got no answer' };
const clock = (iso: string) => { const d = new Date(iso); const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? `at ${time}` : `on ${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${time}`; };

/** The bell: what happened, and what is still to do. */
export function NotificationBell() {
  const router = useRouter();
  const { waiting } = useNav();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'news' | 'todo'>('news');
  const [data, setData] = useState<{ events: BellEvent[]; tasks: Task[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [seen, setSeen] = useState(0);
  /** What counted as new when the panel was opened, so it stays marked while it is read. */
  const [marked, setMarked] = useState(0);
  const [gone, setGone] = useState<string[]>([]);
  useEffect(() => { queueMicrotask(() => { setSeen(readSeen()); setGone(readSkipped().map((id) => `r${id}`)); }); }, []);

  const load = useCallback(async () => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const res = await fetch(`/api/v2/notifications?tz=${encodeURIComponent(tz)}`, { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      setData((await res.json()) as { events: BellEvent[]; tasks: Task[] });
      setFailed(false);
    } catch { setFailed(true); }
  }, []);
  // Read again when somebody calls or writes, and every few minutes for promised calls that come due.
  useEffect(() => {
    queueMicrotask(() => void load());
    const timer = window.setInterval(() => void load(), 180_000);
    return () => window.clearInterval(timer);
  }, [load, waiting.calls, waiting.texts]);

  const events = data?.events ?? [];
  const tasks = (data?.tasks ?? []).filter((t) => !gone.includes(t.key));
  const fresh = countNew(events, seen);
  const toggle = (on: boolean) => {
    setOpen(on);
    if (!on) return;
    setMarked(seen);
    setTab(fresh === 0 && tasks.length > 0 ? 'todo' : 'news');
    const now = Date.now(); writeSeen(now); setSeen(now);
    void load();
  };
  const go = (href: string, before?: () => void) => { setOpen(false); try { before?.(); } catch { /* the page opens without it */ } router.push(href); };
  const toCaller = (id: string) => go(`/v2/inbox?call=${id}`, () => { window.dispatchEvent(new CustomEvent('gd-inbox', { detail: id })); });
  const toTexts = (number: string) => go('/v2/texts', () => { sessionStorage.setItem('gd_v2_text_number', number); });
  const openEvent = (e: BellEvent) => {
    if (e.kind === 'text') toTexts(e.id); else if (e.kind === 'joined') go('/v2/team'); else if (e.kind === 'leads') go('/v2/dialer'); else toCaller(e.id);
  };
  const openTask = (t: Task) => {
    if (t.kind === 'setup') go(t.href ?? '/v2'); else if (t.kind === 'callback') go(`/v2/dialer?lead=${t.id}`); else if (t.kind === 'text') toTexts(t.id); else if (t.kind === 'result') go(`/v2/calls?call=${t.id}`); else toCaller(t.id);
  };
  const done = async (t: Task, on = true) => {
    setGone((g) => (on ? [...g, t.key] : g.filter((k) => k !== t.key)));
    try {
      const res = await fetch('/api/v2/inbox/done', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: t.id, done: on }) });
      if (!res.ok) throw new Error(String(res.status));
      if (on) toast('Done', { action: { label: 'Undo', onClick: () => void done(t, false) } });
    } catch { setGone((g) => (on ? g.filter((k) => k !== t.key) : [...g, t.key])); toast.error('We could not save this. Try again.'); }
  };
  const result = async (t: Task, save: () => Promise<boolean>) => {
    setGone((g) => [...g, t.key]);
    if (!(await save())) setGone((g) => g.filter((k) => k !== t.key));
  };

  const words = (t: Task): { title: string; more: string } => {
    switch (t.kind) {
      case 'setup': return { title: t.who, more: t.note ?? '' };
      case 'callback': return { title: `Call ${named(t.who)} back`, more: `You promised to call ${clock(t.at!)}` };
      case 'caller': return { title: `Call ${named(t.who)} back`, more: `${t.note ?? VIA[t.via ?? 'missed']}, ${ago(t.at!)}` };
      case 'text': return { title: `Answer ${named(t.who)}`, more: t.note ?? '' };
      case 'result': return { title: `How did it go with ${named(t.who)}?`, more: `You talked ${formatDuration(t.seconds ?? 0)}, ${ago(t.at!)}` };
    }
  };

  return (
    <Pop
      label={fresh ? `Notifications, ${fresh} new` : 'Notifications'} width={400} open={open} onOpenChange={toggle} triggerClass="btn btn-icon btn-ghost tool tool-bell"
      trigger={<><Bell size={18} aria-hidden="true" className={fresh ? 'bell-new' : undefined} />{fresh > 0 && <i className="tool-dot" aria-hidden="true" />}</>}
    >
      <div className="bell">
        <div role="tablist" aria-label="Notifications and to-do" className="bell-tabs">
          {([['news', 'Notifications', events.filter((e) => new Date(e.at).getTime() > marked).length], ['todo', 'To-Do', tasks.length]] as const).map(([id, name, n]) => (
            <button key={id} type="button" role="tab" id={`bell-${id}`} aria-selected={tab === id} aria-controls="bell-panel" onClick={() => setTab(id)}>{name}<span className="num" data-on={n > 0}>{n > 99 ? '99+' : n}</span></button>
          ))}
        </div>
        <div className="bell-list" role="tabpanel" id="bell-panel" aria-labelledby={`bell-${tab}`} tabIndex={-1}>
          {!data ? (failed
            ? <div className="bell-none"><p>This list did not load.</p><button type="button" className="btn" onClick={() => void load()}>Try again</button></div>
            : <div className="bell-none" aria-busy="true">{[70, 55, 64].map((w) => <span key={w} className="skel" style={{ width: `${w}%`, height: 13, margin: '9px 0' }} />)}</div>)
            : tab === 'news' ? (events.length === 0
              ? <div className="bell-none"><Pic name="bell" width={190} /><b>No notifications yet</b><p>Missed calls, voicemail, messages and new texts show here.</p></div>
              : <ul>{events.map((e) => {
                const { icon: Icon, text } = EVENT[e.kind];
                return (
                  <li key={e.key}><button type="button" className="bell-item" data-new={new Date(e.at).getTime() > marked} onClick={() => openEvent(e)}>
                    <span className="note-pic" data-kind={e.kind} aria-hidden="true"><Icon size={16} /></span>
                    <span className="note-text"><b><Who name={e.who} /></b><small>{e.kind === 'leads' ? `Handed you ${e.note}` : e.note ?? text}</small></span>
                    <span className="note-when num">{ago(e.at)}</span>
                  </button></li>
                );
              })}</ul>)
              : tasks.length === 0
                ? <div className="bell-none"><Pic name="list" width={190} /><b>Nothing left to do</b><p>Call backs, people who wait and calls without a result show here.</p></div>
                : <ul>{tasks.map((t) => {
                  const w = words(t);
                  return (
                    <li key={t.key} className="bell-task" data-late={t.late}>
                      {t.kind === 'caller' ? <button type="button" className="tick-btn" aria-label={`Mark ${t.who} as done`} title="Mark as done" onClick={() => void done(t)}><Check size={13} aria-hidden="true" /></button>
                        : <span className="tick-btn" data-still aria-hidden="true">{t.kind === 'callback' ? <Clock size={13} /> : t.kind === 'text' ? <MessageSquare size={12} /> : t.kind === 'result' ? <Tag size={12} /> : <ListChecks size={12} />}</span>}
                      <button type="button" className="bell-item" onClick={() => openTask(t)}><span className="note-text"><b>{w.title}</b><small>{w.more}</small></span>{t.kind !== 'result' && <ChevronRight size={16} aria-hidden="true" className="bell-go" />}</button>
                      {t.kind === 'result' && <ResultPick call={t.id} who={named(t.who)} number={t.number} onPick={(save) => void result(t, save)} />}
                    </li>
                  );
                })}</ul>}
        </div>
      </div>
    </Pop>
  );
}
