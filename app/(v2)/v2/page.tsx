'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Check, Phone, PhoneCall } from 'lucide-react';
import { toast } from 'sonner';
import { formatDuration } from '@/lib/v2/call-view';
import { setupSteps, todayList, type SetupState, type Todo } from '@/lib/v2/home-view';
import { reasonFor } from '@/lib/v2/next-up';
import { pollWhileVisible } from '@/lib/v2/poll';
import { deskWords } from '@/lib/v2/receptionist';
import { phoneInfo, timeThere } from '@/lib/v2/phone-info';
import type { DayCall } from '@/lib/v2/day-line';
import { LoadError, PageHeader, dayTime } from '@/components/v2/ui';
import { PhoneNumber } from '@/components/v2/phone-number';
import { DayLine } from '@/components/v2/day-line';
import { Pop } from '@/components/v2/controls';
import { useTexts } from '@/components/v2/texts';
import { KIND } from '@/components/v2/top-tools';
import { Pic } from '@/components/v2/pic';
import { TOUR_SEEN } from '@/components/v2/tour';
import { useNav } from '@/components/v2/nav-context';
import { ago } from '@/components/v2/ago';
import { readSkipped } from '@/components/v2/results';
import { ResultPick } from '@/components/v2/when-field';
import type { QueueLead } from '@/components/v2/queue-table';
import { createClient } from '@/lib/supabase/client';
import { useSupabaseSession } from '@/lib/supabase/hooks';

interface Unfinished { id: string; contact: string; company: string | null; number: string | null; seconds: number; at: string }
interface HomeData {
  day: { date: string; isToday: boolean; night?: boolean; calls: DayCall[] } | null;
  open: Unfinished[]; openCount: number;
  needsReply: Array<{ id: string; contact: string; type: string; at: string; note?: string | null; number?: string | null }>;
  waiting?: number;
  callbacks: Array<{ id: string; name: string; company: string | null; due: string }>;
  meetings?: Array<{ id: string; name: string; company: string | null; due: string }>;
  setup?: SetupState;
}
interface ListNow { next?: QueueLead[]; due: number; ready: number; booked: number; later: number }
interface MyNumber { id: string; phone_number: string; status?: string; stats?: { calls_today?: number; daily_cap?: number } }

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const isNumber = (v: string) => /^\+\d{7,15}$/.test(v);
const Who = ({ name }: { name: string }) => (isNumber(name) ? <PhoneNumber value={name} /> : <>{name}</>);
const hand = (key: string, value: string) => { try { sessionStorage.setItem(key, value); } catch { /* the page opens empty */ } };
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** The day in one sentence, only with what happened. */
function daySentence(day: HomeData['day']): { first: string; rest: string } {
  const made = day?.calls.filter((c) => c.direction === 'outgoing') ?? [];
  const up = made.filter((c) => c.kind === 'talked' || c.kind === 'good').length;
  const talk = (day?.calls ?? []).filter((c) => c.kind === 'talked' || c.kind === 'good').reduce((sum, c) => sum + c.seconds, 0);
  const meetings = made.filter((c) => c.label === 'meeting_booked').length;
  const rest = [up > 0 ? `${up.toLocaleString()} picked up` : made.length > 0 ? 'nobody picked up yet' : '', talk > 0 ? `${formatDuration(talk)} of talking` : '', meetings > 0 ? `${plural(meetings, 'meeting')} booked` : ''].filter(Boolean).join(', ');
  if (!day) return { first: 'No calls this week yet.', rest: 'Every call you make shows here as a mark, as tall as the talk was long.' };
  if (day.isToday) return { first: `${plural(made.length, 'call')} ${day.night ? 'this shift' : 'today'}`, rest };
  const name = new Date(`${day.date}T12:00:00`).toLocaleDateString([], { weekday: 'long' }) + (day.night ? ' night' : '');
  return { first: 'No calls yet today.', rest: `On ${name} you made ${plural(made.length, 'call')}${rest ? `: ${rest}` : ''}.` };
}

/** One person who waits for you: what happened, when, and the one thing to do about it. */
function WaitingRow({ t, now, onDone }: { t: Todo; now: number; onDone: (t: Todo) => void }) {
  const { icon: Icon, label } = KIND[t.kind];
  const late = t.kind === 'callback' && new Date(t.at).getTime() < now;
  const promised = t.kind === 'callback' || t.kind === 'meeting';
  const said = deskWords(t.note);
  const what = t.kind === 'callback' ? `Call promised for ${timeOf(t.at)}` : t.kind === 'meeting' ? `Meeting at ${timeOf(t.at)}${t.company ? `, ${t.company}` : ''}` : t.kind === 'text' ? t.note ?? '' : said ?? label;
  return (
    <li className="hrow" data-late={late}>
      <Icon size={17} aria-hidden="true" className="hrow-icon" />
      <div className="hrow-main"><b><Who name={t.who} />{!promised && <em className="num">{ago(t.at)}</em>}</b><small title={t.note ?? undefined}>{what}</small></div>
      {promised ? <Link href={`/v2/dialer?lead=${t.leadId}`} className="btn btn-sm no-underline">Call</Link>
        : t.kind === 'text' ? <Link href="/v2/texts" className="btn btn-sm no-underline" onClick={() => hand('gd_v2_text_number', t.number!)}>Reply</Link>
        : <Link href={`/v2/inbox?call=${t.id}`} className="btn btn-sm no-underline">{t.kind === 'voicemail' ? 'Listen' : 'Open'}</Link>}
      {!promised && <button type="button" className="btn btn-icon btn-ghost" aria-label={`Mark ${t.who} as done`} title={t.kind === 'text' ? 'Mark as read' : 'Mark as done'} onClick={() => onDone(t)}><Check size={16} aria-hidden="true" /></button>}
    </li>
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
    setMine(n); setOpen(false);
  };
  return (
    <Pop label={goal ? 'Change your goal' : 'Set a goal'} triggerClass="goal-btn" trigger={goal ? <>{made >= goal ? <><b>Goal reached</b> {made} calls, goal {goal.toLocaleString()}</> : <><b className="num">{made}</b> of {goal.toLocaleString()} calls</>}<span className="goal-track" aria-hidden="true"><i style={{ width: `${Math.min(100, (made / goal) * 100)}%` }} /></span></> : 'Set a goal for today'} width={264} focusId="goal-input" open={open} onOpenChange={(o) => { setOpen(o); if (o) setInput(String(goal || 50)); }}>
      <form className="goal-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label htmlFor="goal-input">Calls you want to make each day</label>
        <input id="goal-input" className="field num" type="number" min={0} max={2000} value={input} onChange={(e) => setInput(e.target.value)} />
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </form>
    </Pop>
  );
}

export default function HomePage() {
  const [data, setData] = useState<HomeData | null>(null);
  const [failed, setFailed] = useState(false);
  const [list, setList] = useState<ListNow | null>(null);
  const [numbers, setNumbers] = useState<MyNumber[] | null>(null);
  // The clock belongs to the viewer, so it starts after the page is on screen.
  const [now, setNow] = useState<Date | null>(null);
  const texts = useTexts();
  useEffect(() => {
    queueMicrotask(() => setNow(new Date()));
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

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
  const loadList = useCallback(() => fetch('/api/v2/queue?only=next&sort=best', { credentials: 'same-origin' })
    .then((res) => (res.ok ? res.json() : null)).then((d: ListNow | null) => { if (typeof d?.ready === 'number') setList(d); }).catch(() => undefined), []);
  useEffect(() => {
    queueMicrotask(() => { void load(); void loadList(); });
    const stops = [pollWhileVisible(() => void load(), 30_000), pollWhileVisible(() => void loadList(), 120_000)];
    return () => stops.forEach((stop) => stop());
  }, [load, loadList]);
  useEffect(() => {
    let alive = true;
    void fetch('/api/numbers/list', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { numbers?: MyNumber[] } | null) => { if (alive && d?.numbers) setNumbers(d.numbers.filter((n) => !n.status || n.status === 'active')); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const { openTour } = useNav();
  const setup = data?.setup ? setupSteps(data.setup) : null;
  const firstRun = Boolean(setup?.next);
  // Someone new is shown around once, on a screen wide enough to have the menu.
  useEffect(() => {
    if (!firstRun || window.innerWidth < 768) return;
    try { if (localStorage.getItem(TOUR_SEEN)) return; } catch { return; }
    const t = window.setTimeout(openTour, 700);
    return () => window.clearTimeout(t);
  }, [firstRun, openTour]);

  // Rows the user has just cleared leave at once; the server confirms on the next load.
  const [cleared, setCleared] = useState<string[]>([]);
  const done = async (t: Todo, undo = false) => {
    setCleared((keys) => (undo ? keys.filter((k) => k !== t.key) : [...keys, t.key]));
    try {
      const res = t.kind === 'text'
        ? await fetch(`/api/v2/texts?with=${encodeURIComponent(t.id)}`, { credentials: 'same-origin' })
        : await fetch('/api/v2/inbox/done', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: t.id, done: !undo }) });
      if (!res.ok) throw new Error(String(res.status));
      if (t.kind === 'text') void texts.reload();
      else if (!undo) toast('Marked as done', { action: { label: 'Undo', onClick: () => void done(t, true) } });
      void load();
    } catch {
      setCleared((keys) => keys.filter((k) => k !== t.key));
      toast.error('We could not save this. Try again.');
    }
  };
  const todoAll = data ? todayList({
    waiting: data.needsReply, callbacks: data.callbacks, meetings: data.meetings,
    texts: (texts.threads ?? []).map((t) => ({ number: t.number, body: t.last.body, at: t.last.created_at, unread: t.unread })),
  }) : [];
  const todo = todoAll.filter((t) => !cleared.includes(t.key));
  // Callers beyond the ones listed are still counted, and reached from the last row.
  const more = Math.max(0, (data?.waiting ?? 0) - (data?.needsReply.length ?? 0));


  // Talks that ended without a result. Picking one saves it on the call and on the lead.
  const [saved, setSaved] = useState<string[]>([]);
  useEffect(() => { queueMicrotask(() => setSaved((v) => [...v, ...readSkipped()])); }, []);
  const saveResult = async (u: Unfinished, save: () => Promise<boolean>, value: string) => {
    setSaved((v) => [...v, u.id]);
    if (await save()) { if (value !== 'skip') { void load(); void loadList(); } }
    else setSaved((v) => v.filter((id) => id !== u.id));
  };
  const unfinished = (data?.open ?? []).filter((u) => !saved.includes(u.id));
  const resting = (numbers ?? []).filter((n) => (n.stats?.calls_today ?? 0) >= (n.stats?.daily_cap ?? 100));

  const header = (
    <PageHeader title="Home" sub={now ? now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }) : ''}>
      {data && !firstRun && <Link href="/v2/dialer" className="btn btn-lg btn-primary no-underline"><PhoneCall size={16} aria-hidden="true" />Start dialing</Link>}
    </PageHeader>
  );

  if (failed && !data) return <div className="long">{header}<div className="py-4"><LoadError retry={() => void load()} /></div></div>;
  if (!data) {
    return (
      <div className="long">
        {header}
        <div className="day bleed"><span className="skel" style={{ height: 24, width: '46%' }} /><span className="skel" style={{ height: 120, width: '100%', marginTop: 22 }} /></div>
        <div className="home2 bleed"><section>{[0, 1, 2, 3].map((i) => <span key={i} className="skel" style={{ height: 34, width: '100%', marginBottom: 14 }} />)}</section><section><span className="skel" style={{ height: 34, width: '70%' }} /></section></div>
      </div>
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


  const sentence = daySentence(data.day);
  const madeToday = data.day?.isToday ? data.day.calls.filter((c) => c.direction === 'outgoing').length : 0;
  const open = (list?.due ?? 0) + (list?.ready ?? 0);
  const next = (list?.next ?? []).slice(0, 5);
  // Promised calls that are due already stand first under "Call next".
  const shownNext = new Set(next.map((l) => l.id));
  const waitingNow = todo.filter((t) => t.kind !== 'callback' || !t.leadId || !shownNext.has(t.leadId));
  const waitingAll = waitingNow.length + more;

  return (
    <div className="long">
      {header}
      <section className="day bleed" aria-label="Your calls today">
        <div className="day-top"><h2>{sentence.first}{sentence.rest && <span>{sentence.rest}</span>}</h2><Goal made={madeToday} /></div>
        {data.day && data.day.calls.length > 0 && <div className={data.day.isToday ? undefined : 'dl-past'}><DayLine calls={data.day.calls} now={data.day.isToday ? now : null} /></div>}
        {resting.length > 0 && <p className="day-note">{resting.map((n) => phoneInfo(n.phone_number).text).join(' and ')} reached {resting.length === 1 ? 'its' : 'their'} calls for today and {resting.length === 1 ? 'is' : 'are'} back tomorrow.</p>}
      </section>

      <div className="home2 bleed">
        <section aria-labelledby="h-next">
          <header><h2 id="h-next">Call next</h2>{list && open > 0 && <Link href="/v2/dialer">All {open.toLocaleString()} you can call now</Link>}</header>
          {!list ? [0, 1, 2, 3].map((i) => <span key={i} className="skel" style={{ height: 34, width: '100%', marginBottom: 14 }} />)
            : next.length === 0 ? (
              <div className="home-calm"><Pic name="queue" width={150} /><p className="home-none">{list.later + list.booked > 0 ? `Nobody is inside calling hours right now. ${plural(list.later + list.booked, 'person', 'people')} can be called later.` : <>Everyone on your list is done. <Link href="/v2/leads/import" className="link">Import leads</Link></>}</p></div>
            ) : (
              <ol className="hlist">
                {next.map((l) => {
                  const info = phoneInfo(l.phone), clock = timeThere(info.timeZone);
                  const work = [l.title, l.company].filter(Boolean).join(', ');
                  return (
                    <li key={l.id} className="hrow">
                      <div className="hrow-main"><b>{l.name ?? <PhoneNumber value={l.phone} />}</b><small>{work || (l.name ? info.text : 'No name yet')}</small></div>
                      <div className="hrow-why"><span>{reasonFor(l, now ?? undefined)}</span><small>{[clock, info.place].filter(Boolean).join(' in ')}</small></div>
                      <Link href={`/v2/dialer?lead=${l.id}`} className="btn btn-sm no-underline" aria-label={`Call ${l.name ?? info.text}`}><Phone size={15} aria-hidden="true" />Call</Link>
                    </li>
                  );
                })}
              </ol>
            )}
        </section>

        <div>
          <section aria-labelledby="h-wait">
            <header><h2 id="h-wait">Waiting for you{waitingAll > 0 && <span className="num">{waitingAll}</span>}</h2>{waitingAll > 4 && <Link href="/v2/inbox">See all</Link>}</header>
            {waitingAll === 0 ? <div className="home-calm"><Pic name="list" width={104} /><p className="home-none">Nobody. Missed calls, messages, promised calls and new texts come here.</p></div>
              : <ul className="hlist">{waitingNow.slice(0, 4).map((t) => <WaitingRow key={t.key} t={t} now={now?.getTime() ?? 0} onDone={(x) => void done(x)} />)}</ul>}
          </section>
          {unfinished.length > 0 && (
            <section aria-labelledby="h-open">
              <header><h2 id="h-open">How did these go?</h2></header>
              <p className="home-hint">You talked, but no result was saved. A result decides when they are called again.</p>
              <ul className="hlist">
                {unfinished.slice(0, 4).map((u) => (
                  <li key={u.id} className="hrow">
                    <div className="hrow-main"><b><Link href={`/v2/calls?call=${u.id}`}><Who name={u.contact} /></Link></b><small>Talked {formatDuration(u.seconds)}, {dayTime(u.at)}</small></div>
                    <ResultPick call={u.id} who={u.contact} number={u.number} onPick={(save, v) => void saveResult(u, save, v)} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
