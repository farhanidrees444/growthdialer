'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Check, ChevronRight, Phone, PhoneCall, PhoneIncoming, PhoneOutgoing, Play, Target } from 'lucide-react';
import { formatDuration } from '@/lib/v2/call-view';
import { adviceFrom, change, rate, type Tally } from '@/lib/v2/insights';
import { setupSteps, todayList, type SetupState, type Todo } from '@/lib/v2/home-view';
import { Avatar, LoadError, PageHeader, Tabs } from '@/components/v2/ui';
import { PhoneNumber } from '@/components/v2/phone-number';
import { Result, resultOf } from '@/components/v2/lead';
import { Block, Dashboard } from '@/components/v2/templates';
import { ActivityChart, ChartKey, Delta, Funnel, Kpis } from '@/components/v2/charts';
import { useInsights } from '@/components/v2/use-insights';
import { useSaved } from '@/components/v2/saved';
import { useNav } from '@/components/v2/nav-context';
import { Pop } from '@/components/v2/controls';
import { createClient } from '@/lib/supabase/client';
import { useSupabaseSession } from '@/lib/supabase/hooks';
import { useTexts } from '@/components/v2/texts';
import { KIND, ago } from '@/components/v2/top-tools';
import { toast } from 'sonner';

interface HomeData {
  needsReply: Array<{ id: string; contact: string; type: string; at: string; note?: string | null; number?: string | null }>;
  waiting?: number;
  callbacks: Array<{ id: string; name: string; company: string | null; due: string }>;
  setup?: SetupState;
  leads?: number;
}

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const isNumber = (v: string) => /^\+\d{7,15}$/.test(v);
const Who = ({ name }: { name: string }) => (isNumber(name) ? <PhoneNumber value={name} /> : <>{name}</>);
interface MyNumber { id: string; phone_number: string; label: string | null; status?: string; stats?: { calls_today?: number; daily_cap?: number; connect_rate?: number; total_calls?: number } }
interface ListNow { due: number; ready: number; booked: number; later: number; fresh: number; places: Array<{ name: string; count: number }> }
type Period = '1' | '7' | '30';
const PERIODS: Array<{ value: Period; label: string }> = [{ value: '1', label: 'Today' }, { value: '7', label: '7 days' }, { value: '30', label: '30 days' }];
const hourText = (key: string) => `${Number(key) % 12 || 12} ${Number(key) < 12 ? 'AM' : 'PM'}`;
const dayText = (key: string, long = false) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString([], long ? { weekday: 'long', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short' }); };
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
        : t.kind === 'voicemail' ? <Link href={`/v2/inbox?call=${t.id}`} className="btn btn-sm no-underline">Listen</Link>
        : callBack ?? <Link href={`/v2/inbox?call=${t.id}`} className="btn btn-sm no-underline">Open</Link>}
      {t.kind !== 'callback' && <button type="button" className="btn btn-icon btn-ghost todo-done" aria-label={`Mark ${t.who} as done`} title={t.kind === 'text' ? 'Mark as read' : 'Mark as done'} onClick={() => onDone(t)}><Check size={16} aria-hidden="true" /></button>}
    </div>
  );
}

/** How many calls you want to make today. Kept with the account, so it is the same on every device. */
function Goal({ made }: { made: number }) {
  const session = useSupabaseSession();
  const saved = Number(session?.user?.user_metadata?.daily_call_goal) || 0;
  const [mine, setMine] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const goal = mine ?? saved;
  const save = async () => {
    const n = Math.round(Number(input));
    if (!Number.isFinite(n) || n < 0 || n > 2000) { toast.error('Choose a number from 0 to 2,000.'); return; }
    setBusy(true);
    const { error } = await createClient().auth.updateUser({ data: { daily_call_goal: n } });
    setBusy(false);
    if (error) { toast.error('We could not save your goal. Try again.'); return; }
    setMine(n); setOpen(false); toast(n ? `Goal set to ${n} calls a day` : 'Goal removed');
  };
  const left = Math.max(0, goal - made);
  return (
    <div className="goal">
      <div className="goal-top">
        <Target size={16} aria-hidden="true" />
        <span className="grow">{goal ? (left ? <><b className="num">{made}</b> of {goal} calls today</> : <b>Goal reached: {made} calls</b>) : 'No daily goal yet'}</span>
        <Pop label={goal ? 'Change your goal' : 'Set a goal'} triggerClass="link" trigger={goal ? 'Change' : 'Set a goal'} width={264} focusId="goal-input" open={open} onOpenChange={(o) => { setOpen(o); if (o) setInput(String(goal || 50)); }}>
          <form className="goal-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <label htmlFor="goal-input">Calls you want to make each day</label>
            <input id="goal-input" className="field num" type="number" min={0} max={2000} value={input} onChange={(e) => setInput(e.target.value)} />
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
          </form>
        </Pop>
      </div>
      {goal > 0 && <div className="goal-bar" role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(made, goal)} aria-label="Calls made today against your goal"><i style={{ width: `${Math.min(100, (made / goal) * 100)}%` }} /></div>}
    </div>
  );
}

export default function HomePage() {
  const { features } = useNav();
  const [period, setPeriod] = useSaved<Period>('gd_v2_home_period', '1', ['1', '7', '30']);
  const { data: ins, failed: insFailed, stale, reload } = useInsights(Number(period));
  const [list, setList] = useState<ListNow | null>(null);
  useEffect(() => {
    let alive = true;
    const read = () => void fetch('/api/v2/queue?only=counts', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null)).then((d: ListNow | null) => { if (alive && typeof d?.ready === 'number') setList(d); }).catch(() => undefined);
    read();
    const timer = window.setInterval(read, 120_000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);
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

  const header = (
    <PageHeader title="Home" sub={today}>
      {data && !firstRun && <Tabs label="Period" value={period} onChange={setPeriod} options={PERIODS} />}
      {data && !firstRun && <Link href="/v2/dialer" className="btn btn-lg btn-primary no-underline"><PhoneCall size={16} aria-hidden="true" />Start dialing</Link>}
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

  const callsLink = (q: string) => `/v2/calls?days=${period === '1' ? `7&day=${new Date().toLocaleDateString('en-CA')}` : period}&${q}`;
  const vs = period === '1' ? 'yesterday by this time' : `the ${period} days before`;
  const line = (pick: (t: Tally) => number) => ins?.daily.map(pick);
  const pts = ins && ins.now.made > 0 && ins.before.made > 0 ? rate(ins.now.pickups, ins.now.made) - rate(ins.before.pickups, ins.before.made) : null;
  const delta = (pick: (t: Tally) => number) => (ins ? <Delta value={change(pick(ins.now), pick(ins.before))} vs={vs} /> : null);
  const madeToday = ins?.daily[ins.daily.length - 1]?.made ?? 0;
  const tip = ins ? adviceFrom(ins)[0] : undefined;
  const open = (list?.due ?? 0) + (list?.ready ?? 0);
  const all = open + (list?.booked ?? 0) + (list?.later ?? 0);

  const side = (
    <>
      <section className="now">
        {list ? (
          <>
            <h2><b className="num">{open.toLocaleString()}</b>{open === 1 ? 'person' : 'people'} you can call now</h2>
            {all > 0 && (
              <>
                <div className="now-bar" aria-hidden="true">
                  <i data-k="due" style={{ flexGrow: list.due }} /><i data-k="ready" style={{ flexGrow: list.ready }} /><i data-k="later" style={{ flexGrow: list.later + list.booked }} />
                </div>
                <ul>
                  {list.due > 0 && <li><i data-k="due" />Call backs due<b className="num">{list.due.toLocaleString()}</b></li>}
                  <li><i data-k="ready" />Inside calling hours<b className="num">{list.ready.toLocaleString()}</b></li>
                  {list.later + list.booked > 0 && <li><i data-k="later" />Later<b className="num">{(list.later + list.booked).toLocaleString()}</b></li>}
                </ul>
                {list.places.length > 0 && <p>Most are in {list.places.map((x) => x.name).join(', ')}.</p>}
              </>
            )}
            {all === 0 && <p>Everyone on your list is done. Import more leads to keep calling.</p>}
          </>
        ) : <><span className="skel" style={{ height: 24, width: '70%' }} /><span className="skel" style={{ height: 8, width: '100%', marginTop: 14 }} /><span className="skel" style={{ height: 40, width: '100%', marginTop: 14 }} /></>}
        <Goal made={madeToday} />
      </section>

      {ins && ins.now.made > 0 && <Block title="From call to meeting" action={<Link href="/v2/reports">Reports</Link>}><Funnel t={ins.now} /></Block>}

      {numbers && numbers.length > 0 && (
        <Block title="Your numbers" action={<Link href="/v2/numbers">Manage</Link>}>
          {numbers.slice(0, 4).map((n) => {
            const used = n.stats?.calls_today ?? 0, cap = n.stats?.daily_cap ?? 100;
            return (
              <div key={n.id} className="num-row">
                <div><b><PhoneNumber value={n.phone_number} /></b><span className="num">{used >= cap ? 'Resting until tomorrow' : `${used} of ${cap} today`}</span></div>
                <div className="goal-bar" aria-hidden="true"><i data-full={used >= cap} style={{ width: `${Math.min(100, (used / cap) * 100)}%` }} /></div>
                {(n.stats?.total_calls ?? 0) >= 10 && <small>{n.stats?.connect_rate ?? 0}% picked up in the last 30 days</small>}
              </div>
            );
          })}
        </Block>
      )}

      {features.includes('receptionist') && ins && (
        <Block title="AI Receptionist" action={<Link href="/v2/receptionist">Open</Link>}>
          <p className="desk-line">{ins.desk.calls > 0
            ? <><b className="num">{ins.desk.calls}</b> {ins.desk.calls === 1 ? 'call' : 'calls'} answered for you, <b className="num">{formatDuration(ins.desk.seconds)}</b> of talking</>
            : <span className="mute">No calls to answer {period === '1' ? 'today' : 'in this period'}.</span>}</p>
        </Block>
      )}
    </>
  );

  return (
    <Dashboard header={header} side={side} top={ins ? (
      <Kpis items={[
        { label: 'Calls made', value: ins.now.made.toLocaleString(), delta: delta((t) => t.made), note: ins.now.incoming ? `and ${ins.now.incoming} incoming` : undefined, line: line((t) => t.made), href: callsLink('dir=outgoing') },
        { label: 'Picked up', value: `${rate(ins.now.pickups, ins.now.made)}%`, delta: <Delta value={pts} unit=" pts" vs={vs} />, note: `${ins.now.pickups} of ${ins.now.made}`, line: ins.daily.filter((t) => t.made > 0).map((t) => rate(t.pickups, t.made)), href: callsLink('show=connected&dir=outgoing') },
        { label: 'Conversations', value: ins.now.conversations.toLocaleString(), delta: delta((t) => t.conversations), note: '30 sec or more', line: line((t) => t.conversations) },
        { label: 'Talk time', value: formatDuration(ins.now.talkSeconds), delta: delta((t) => t.talkSeconds), note: ins.now.pickups + ins.now.answered > 0 ? `${formatDuration(ins.now.talkSeconds / (ins.now.pickups + ins.now.answered))} a call` : undefined, line: line((t) => t.talkSeconds) },
        { label: 'Meetings booked', value: ins.now.meetings.toLocaleString(), delta: delta((t) => t.meetings), note: ins.now.meetings ? `1 in ${Math.round(ins.now.made / ins.now.meetings)} calls` : undefined, line: line((t) => t.meetings) },
      ]} />
    ) : <div className="kpis bleed">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="kpi"><span className="skel" style={{ height: 12, width: 80 }} /><span className="skel" style={{ height: 26, width: 64, marginTop: 10 }} /><span className="skel" style={{ height: 12, width: 100, marginTop: 14 }} /></div>)}</div>}>
      {todo.length + more > 0 && (
        <Block title="Needs you" note={String(todo.length + more)} action={<Link href="/v2/inbox">Open Inbox</Link>}>
          {todo.slice(0, 4).map((t) => <TodoRow key={t.key} t={t} now={now} onDone={(x) => void done(x)} />)}
          {todo.length + more > 4 && <Link href="/v2/inbox" className="more-row">{todo.length + more - 4} more waiting<ChevronRight size={15} aria-hidden="true" /></Link>}
        </Block>
      )}

      {insFailed && !ins ? <LoadError retry={reload} /> : !ins ? <span className="skel" style={{ height: 230, width: '100%' }} /> : (
        <div className="hq" data-stale={stale}>
          <Block title={period === '1' ? 'Calls by hour' : 'Calls by day'} action={<ChartKey />}>
            {ins.now.made > 0 ? (
              <ActivityChart
                slices={ins.series} label={(k) => (ins.days === 1 ? hourText(k) : dayText(k))} long={(k) => (ins.days === 1 ? hourText(k) : dayText(k, true))}
                summary={`${ins.now.made} calls made, ${ins.now.pickups} picked up. Use the arrow keys to read each bar.`}
              />
            ) : (
              <div className="chart-none"><b>{period === '1' ? 'No calls made yet today' : 'No calls made in this period'}</b><span>Your first call starts this chart.</span></div>
            )}
            {tip && <Link href={tip.href} className="tip-row"><b>{tip.text}</b><span>{tip.more}</span><ChevronRight size={15} aria-hidden="true" /></Link>}
          </Block>

          <Block title="Latest calls" action={ins.latest.length > 0 ? <Link href="/v2/calls">All calls</Link> : undefined}>
            {ins.latest.length === 0 ? <p className="mute m-0">Calls appear here as soon as they end.</p> : (
              <table className="q q-latest">
                <thead><tr><th scope="col">Who</th><th scope="col">Result</th><th scope="col" className="hide-phone">Length</th><th scope="col">When</th></tr></thead>
                <tbody>
                  {ins.latest.map((c) => {
                    const Way = c.direction === 'incoming' ? PhoneIncoming : PhoneOutgoing;
                    return (
                      <tr key={c.id}>
                        <th scope="row"><Link href={`/v2/calls?call=${c.id}`} className="who"><Avatar name={isNumber(c.contact) || c.contact === 'Hidden number' ? null : c.contact} /><span className="min-w-0"><b><Who name={c.contact} /></b><small><Way size={12} aria-label={c.direction === 'incoming' ? 'Incoming' : 'Outgoing'} />{c.company ?? (c.direction === 'incoming' ? 'Incoming' : 'Outgoing')}</small></span></Link></th>
                        <td><Result value={c.message ? 'message_taken' : resultOf(c)} /></td>
                        <td className="num mute hide-phone">{c.seconds > 0 && c.result !== 'missed' ? formatDuration(c.seconds) : ''}{c.recorded && <Play size={13} color="var(--violet)" aria-label="Has a recording" />}</td>
                        <td className="num mute">{ago(c.at)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </Block>
        </div>
      )}
    </Dashboard>
  );
}
