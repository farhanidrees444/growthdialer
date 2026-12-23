'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Bot, Check, Clock, MessageSquare, Phone, PhoneCall, PhoneMissed, Voicemail, type LucideIcon } from 'lucide-react';
import { formatDuration, type DaySummary } from '@/lib/v2/call-view';
import { setupSteps, todayHeadline, todayList, type SetupState, type Todo, type TodoKind } from '@/lib/v2/home-view';
import { LoadError, PageHeader } from '@/components/v2/ui';
import { PhoneNumber } from '@/components/v2/phone-number';
import { Result, resultOf } from '@/components/v2/lead';
import { Block, Dashboard } from '@/components/v2/templates';
import { useTexts } from '@/components/v2/texts';
import { toast } from 'sonner';

interface HomeData {
  timeZone: string;
  summary: DaySummary;
  recent: Array<{ id: string; contact: string; company: string | null; direction: string; result: string; disposition: string | null; seconds: number; at: string; message?: boolean }>;
  needsReply: Array<{ id: string; contact: string; type: string; at: string; note?: string | null; number?: string | null }>;
  waiting?: number;
  callbacks: Array<{ id: string; name: string; company: string | null; due: string }>;
  setup?: SetupState;
  leads?: number;
}

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const isNumber = (v: string) => /^\+\d{7,15}$/.test(v);
const Who = ({ name }: { name: string }) => (isNumber(name) ? <PhoneNumber value={name} /> : <>{name}</>);
interface MyNumber { id: string; phone_number: string; label: string | null; status?: string; stats?: { calls_today?: number; daily_cap?: number } }
function ago(iso: string): string {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const hr = Math.round(min / 60);
  return hr < 24 ? `${hr} hr ago` : `${Math.round(hr / 24)} d ago`;
}

const KIND: Record<TodoKind, { icon: LucideIcon; label: string }> = {
  message: { icon: Bot, label: 'Left a message with your receptionist' },
  callback: { icon: Clock, label: 'You promised a call' },
  voicemail: { icon: Voicemail, label: 'Left a voicemail' },
  missed: { icon: PhoneMissed, label: 'Called and got no answer' },
  text: { icon: MessageSquare, label: 'Sent you a text' },
};
const hand = (key: string, value: string) => { try { sessionStorage.setItem(key, value); } catch { /* the page opens empty */ } };

/** One person who needs you: what happened, when, and the one thing to do about it. */
function TodoRow({ t, now, onDone }: { t: Todo; now: number; onDone: (t: Todo) => void }) {
  const { icon: Icon, label } = KIND[t.kind];
  const late = t.kind === 'callback' && new Date(t.at).getTime() < now;
  const what = t.kind === 'callback' ? [t.company, late ? 'Call back is overdue' : 'Call back due'].filter(Boolean).join(', ')
    : t.kind === 'text' ? `${t.unread > 1 ? `${t.unread} new texts. ` : ''}${t.note ?? ''}`
    : t.note ?? label;
  const callBack = t.number ? <Link href="/v2/dialer" className="btn btn-sm no-underline" onClick={() => hand('gd_v2_dial_number', t.number!)}><Phone size={15} color="var(--violet)" aria-hidden="true" />Call back</Link> : null;
  return (
    <div className="todo" data-kind={t.kind}>
      <span className="todo-pic" aria-hidden="true"><Icon size={17} /></span>
      <div className="grow"><b><Who name={t.who} /></b><small title={t.note ?? undefined}>{what}</small></div>
      <span className="when num" style={late ? { color: '#b3232b', fontWeight: 600 } : undefined}>{t.kind === 'callback' ? timeOf(t.at) : ago(t.at)}</span>
      {t.kind === 'callback' ? <Link href={`/v2/dialer?lead=${t.leadId}`} className="btn btn-sm no-underline"><Phone size={15} color="var(--violet)" aria-hidden="true" />Call</Link>
        : t.kind === 'text' ? <Link href="/v2/texts" className="btn btn-sm no-underline" onClick={() => hand('gd_v2_text_number', t.number!)}>Reply</Link>
        : t.kind === 'voicemail' ? <Link href="/v2/inbox" className="btn btn-sm no-underline">Listen</Link>
        : callBack ?? <Link href="/v2/inbox" className="btn btn-sm no-underline">Open</Link>}
      {t.kind !== 'callback' && <button type="button" className="btn btn-icon btn-ghost todo-done" aria-label={`Mark ${t.who} as done`} title={t.kind === 'text' ? 'Mark as read' : 'Mark as done'} onClick={() => onDone(t)}><Check size={16} aria-hidden="true" /></button>}
    </div>
  );
}

export default function HomePage() {
  const [data, setData] = useState<HomeData | null>(null);
  const [failed, setFailed] = useState(false);
  // The date depends on the viewer's clock, so it renders after mount.
  const [today, setToday] = useState('');
  const texts = useTexts();
  useEffect(() => { queueMicrotask(() => setToday(new Date().toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }))); }, []);

  const load = useCallback(async () => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const res = await fetch(`/api/v2/home?tz=${encodeURIComponent(tz)}`, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      setData((await res.json()) as HomeData);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => void load());
    const timer = window.setInterval(() => void load(), 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const [numbers, setNumbers] = useState<MyNumber[] | null>(null);
  useEffect(() => {
    let alive = true;
    void fetch('/api/numbers/list', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { numbers?: MyNumber[] } | null) => { if (alive && d?.numbers) setNumbers(d.numbers.filter((n) => !n.status || n.status === 'active')); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);
  const now = new Date().getTime();

  const s = data?.summary;
  const setup = data?.setup ? setupSteps(data.setup) : null;
  const firstRun = Boolean(setup?.next);

  // Rows the user has just cleared leave at once; the server confirms on the next load.
  const [cleared, setCleared] = useState<string[]>([]);
  const done = async (t: Todo, undo = false) => {
    setCleared((keys) => (undo ? keys.filter((k) => k !== t.key) : [...keys, t.key]));
    try {
      const res = t.kind === 'text'
        ? await fetch(`/api/v2/texts?with=${encodeURIComponent(t.id)}`, { credentials: 'same-origin' })
        : await fetch('/api/v2/inbox/done', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: t.id, done: !undo }) });
      if (!res.ok) throw new Error(String(res.status));
      if (t.kind === 'text') { toast('Marked as read'); void texts.reload(); }
      else if (!undo) toast('Marked as done', { action: { label: 'Undo', onClick: () => void done(t, true) } });
      void load();
    } catch {
      setCleared((keys) => keys.filter((k) => k !== t.key));
      toast.error('We could not save this. Try again.');
    }
  };
  const todoAll = data ? todayList({
    waiting: data.needsReply, callbacks: data.callbacks,
    texts: (texts.threads ?? []).map((t) => ({ number: t.number, body: t.last.body, at: t.last.created_at, unread: t.unread })),
  }) : [];
  const todo = todoAll.filter((t) => !cleared.includes(t.key));
  // Callers beyond the ones listed are still counted, and reached from the last row.
  const more = Math.max(0, (data?.waiting ?? 0) - (data?.needsReply.length ?? 0));
  const [line1, line2] = s ? todayHeadline(todo.length + more, s) : ['', ''];
  const resting = (numbers ?? []).filter((n) => (n.stats?.calls_today ?? 0) >= (n.stats?.daily_cap ?? 100));

  const header = (
    <PageHeader title="Home" sub={today}>
      {!firstRun && <Link href="/v2/dialer" className="btn btn-lg btn-primary no-underline only-mobile"><PhoneCall size={16} aria-hidden="true" />Start dialing</Link>}
    </PageHeader>
  );

  if (failed && !data) return <Dashboard header={header}><LoadError retry={() => void load()} /></Dashboard>;

  if (!data) {
    return (
      <Dashboard header={header}>
        <span className="skel" style={{ height: 30, width: '55%' }} />
        <span className="skel" style={{ height: 30, width: '38%' }} />
        <span className="skel" style={{ height: 64, width: '100%' }} />
        <span className="skel" style={{ height: 150, width: '100%' }} />
      </Dashboard>
    );
  }

  if (firstRun && setup) {
    const left = setup.steps.filter((x) => !x.done).length;
    return (
      <div className="fit" style={{ overflowY: 'auto' }}>
        {header}
        <div className="first">
          <h2>{left === 1 ? 'Your first call is one step away.' : `Your first call is ${left === 2 ? 'two' : 'three'} steps away.`}</h2>
          <p>It takes about five minutes. This list goes away when you are done.</p>
          <ol>
            {setup.steps.map((step, i) => {
              const on = step.key === setup.next?.key;
              return (
                <li key={step.key} data-state={step.done ? 'done' : on ? 'now' : 'next'}>
                  <span className="n" aria-hidden="true">{step.done ? <Check size={18} /> : i + 1}</span>
                  <div className="grow"><b>{step.title}{step.done ? <span className="sr-only"> (done)</span> : null}</b><span>{step.done && step.key === 'number' && numbers?.[0] ? <><PhoneNumber value={numbers[0].phone_number} /> is yours.</> : step.text}</span></div>
                  {on && <Link href={step.href} className="btn btn-lg btn-primary no-underline">{step.action}</Link>}
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    );
  }

  const side = (
    <>
      {s && (
        <Block title="Today so far">
          <div className="today4">
            <div><b className="num">{s.calls}</b><span>Calls</span></div>
            <div><b className="num">{s.connected}</b><span>Conversations</span>{s.calls > 0 && <small>{s.connectRate}% picked up</small>}</div>
            <div><b className="num">{formatDuration(s.talkSeconds)}</b><span>Talk time</span>{s.connected > 0 && <small>{formatDuration(s.avgTalkSeconds)} average</small>}</div>
            <div><b className="num">{s.meetings}</b><span>Meetings booked</span></div>
          </div>
        </Block>
      )}
      <Block title="Latest calls" action={data.recent.length > 0 ? <Link href="/v2/calls">All calls</Link> : undefined}>
        {data.recent.length === 0 ? <p className="mute m-0">No calls in the last two days.</p>
          : data.recent.slice(0, 6).map((r) => (
            <div key={r.id} className="prow prow-tall">
              <div className="grow"><b><Who name={r.contact} /></b><small><Result value={r.message ? 'message_taken' : resultOf({ ...r, direction: r.direction.toLowerCase() })} /></small></div>
              <div className="when num">{timeOf(r.at)}</div>
            </div>
          ))}
      </Block>
      {resting.length > 0 && (
        <Block title="Resting numbers">
          {resting.map((n) => <p key={n.id} className="mute m-0"><PhoneNumber value={n.phone_number} /> reached its calls for today. It is back tomorrow.</p>)}
        </Block>
      )}
    </>
  );

  return (
    <Dashboard header={header} side={side}>
      <h2 className="lead-line">{line1}<span>{line2}</span></h2>

      <Block title="Needs you" note={todo.length + more > 0 ? String(todo.length + more) : undefined} scroll>
        {todo.length === 0 ? <p className="mute m-0" style={{ padding: '14px 0' }}>Nobody is waiting. Messages, call backs, missed calls and new texts show here.</p>
          : todo.map((t) => <TodoRow key={t.key} t={t} now={now} onDone={(x) => void done(x)} />)}
        {more > 0 && <div className="todo"><div className="grow mute">And {more} more waiting for a call back.</div><Link href="/v2/inbox" className="btn btn-sm no-underline">Open Inbox</Link></div>}
      </Block>

      <div className="start-row">
        <div className="grow"><b>{todo.length > 0 ? 'Then work your list' : 'Work your list'}</b><small>{data.leads ? `${data.leads.toLocaleString()} ${data.leads === 1 ? 'lead' : 'leads'}. People inside calling hours are called first.` : 'People inside calling hours are called first.'}</small></div>
        <Link href="/v2/dialer" className="btn btn-lg btn-primary no-underline"><PhoneCall size={16} aria-hidden="true" />Start dialing</Link>
      </div>
    </Dashboard>
  );
}
