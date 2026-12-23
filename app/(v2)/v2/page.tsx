'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Check, Phone, PhoneCall } from 'lucide-react';
import { formatDuration, type DaySummary } from '@/lib/v2/call-view';
import { homeHeadline, hourName, setupSteps, type SetupState } from '@/lib/v2/home-view';
import { Avatar, LoadError, PageHeader } from '@/components/v2/ui';
import { PhoneNumber } from '@/components/v2/phone-number';
import { Result, resultOf } from '@/components/v2/lead';
import { Block, Dashboard, NextStep } from '@/components/v2/templates';

interface HomeData {
  timeZone: string;
  summary: DaySummary;
  recent: Array<{ id: string; contact: string; company: string | null; direction: string; result: string; disposition: string | null; seconds: number; at: string }>;
  needsReply: Array<{ id: string; contact: string; type: string; at: string; note?: string | null }>;
  waiting?: number;
  callbacks: Array<{ id: string; name: string; company: string | null; due: string }>;
  setup?: SetupState;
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

export default function HomePage() {
  const [data, setData] = useState<HomeData | null>(null);
  const [failed, setFailed] = useState(false);
  // The date depends on the viewer's clock, so it renders after mount.
  const [today, setToday] = useState('');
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
  const callBack = (number: string) => { try { sessionStorage.setItem('gd_v2_dial_number', number); } catch { /* the Dialer opens empty */ } };
  const now = new Date().getTime();

  const s = data?.summary;
  const setup = data?.setup ? setupSteps(data.setup) : null;
  const firstRun = Boolean(setup?.next);

  // Show the hours that had calls, with an hour either side, and never fewer than eight bars.
  const all = s?.byHour ?? [];
  const active = all.filter((h) => h.calls > 0).map((h) => h.hour);
  let from = active.length ? Math.max(0, Math.min(...active) - 1) : 9;
  let to = active.length ? Math.min(23, Math.max(...active) + 1) : 17;
  while (to - from < 7) { if (to < 23) to += 1; else from -= 1; }
  const hours = all.filter((h) => h.hour >= from && h.hour <= to);
  const peak = Math.max(1, ...hours.map((h) => h.calls));
  const [line1, line2] = s && data ? homeHeadline(s, data.waiting ?? data.needsReply.length, data.callbacks.length) : ['', ''];

  const header = (
    <PageHeader title="Home" sub={today}>
      {!firstRun && <Link href="/v2/dialer" className="btn btn-lg btn-primary no-underline"><PhoneCall size={16} aria-hidden="true" />Start dialing</Link>}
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
      <Block title="Call back today" note={data.callbacks.length > 0 ? `${data.callbacks.length} due` : undefined}>
        {data.callbacks.length === 0
          ? <p className="mute m-0">Nobody is due. Mark a call as Call back and it shows here on its day.</p>
          : data.callbacks.map((c) => (
              <div key={c.id} className="prow prow-tall">
                <Avatar name={c.name} size={34} />
                <div className="grow"><b><Who name={c.name} /></b>{c.company && <small>{c.company}</small>}</div>
                <span className="font-medium" style={new Date(c.due).getTime() < now ? { color: '#b3232b' } : undefined}>{timeOf(c.due)}</span>
                <Link href={`/v2/dialer?lead=${c.id}`} className="btn btn-icon no-underline" aria-label={`Call ${c.name}`} title="Call back"><Phone size={15} color="var(--violet)" aria-hidden="true" /></Link>
              </div>
            ))}
      </Block>
      <Block title="Waiting in Inbox" note={data.needsReply.length > 0 ? String(data.waiting ?? data.needsReply.length) : undefined} action={data.needsReply.length > 0 ? <Link href="/v2/inbox">Open Inbox</Link> : undefined}>
        {data.needsReply.length === 0
          ? <p className="mute m-0">Nobody is waiting. Missed calls and voicemail show here.</p>
          : data.needsReply.map((n) => (
              <div key={n.id} className="prow prow-tall">
                <Avatar name={n.contact} size={34} />
                <div className="grow"><b><Who name={n.contact} /></b><small className="block truncate" title={n.note ?? undefined}>{n.note ?? `${n.type === 'Voicemail' ? 'Voicemail' : n.type === 'Message' ? 'Message taken' : 'Missed call'}, ${ago(n.at)}`}</small></div>
                {isNumber(n.contact)
                  ? <Link href="/v2/dialer" className="btn btn-icon no-underline" onClick={() => callBack(n.contact)} aria-label={`Call ${n.contact}`} title="Call back"><Phone size={15} color="var(--violet)" aria-hidden="true" /></Link>
                  : <Link href="/v2/inbox" className="btn btn-sm no-underline" aria-label={`Open ${n.contact} in Inbox`}>Open</Link>}
              </div>
            ))}
      </Block>
      {numbers && numbers.length > 0 && (
        <Block title="Your numbers today">
          {numbers.map((n) => {
            const used = n.stats?.calls_today ?? 0, cap = n.stats?.daily_cap ?? 100;
            return (
              <div key={n.id} className="use">
                <div><span title={n.label ?? undefined}><PhoneNumber value={n.phone_number} /></span><span className="num mute whitespace-nowrap">{used >= cap ? 'Resting' : `${used} of ${cap} calls`}</span></div>
                <i><u style={{ width: `${Math.min(100, (used / Math.max(1, cap)) * 100)}%`, background: used >= cap ? 'var(--wait)' : undefined }} /></i>
              </div>
            );
          })}
        </Block>
      )}
    </>
  );

  return (
    <Dashboard header={header} side={side}>
      <h2 className="lead-line">{line1}{line2 && <><br />{line2}</>}</h2>

      {s && (
        <div className="stats">
          <div><div className="n num">{s.calls}</div><div className="l">Calls today</div></div>
          <div><div className="n num">{s.connected}</div><div className="l">Conversations</div>{s.calls > 0 && <small>{s.connectRate}% picked up</small>}</div>
          <div><div className="n num">{formatDuration(s.talkSeconds)}</div><div className="l">Talk time</div>{s.connected > 0 && <small>{formatDuration(s.avgTalkSeconds)} average</small>}</div>
          <div><div className="n num">{s.meetings}</div><div className="l">Meetings booked</div></div>
        </div>
      )}

      {s && s.calls > 0 && (
        <Block title="Pickups by hour" action={<span className="flex gap-4"><span className="key v">Picked up</span><span className="key">No pickup</span></span>}>
          <div className="hours" role="img" aria-label={`Calls per hour today. ${s.calls} calls, ${s.connected} picked up.`}>
            {hours.map((h) => (
              <div key={h.hour} className="col" title={`${hourName(h.hour)}: ${h.calls} calls, ${h.connected} picked up`}>
                {h.calls > 0 && hours.length <= 16 && <div className="cap num">{h.calls}</div>}
                <div className="bar" data-none={h.calls === 0} style={{ height: `${h.calls ? Math.max(6, (h.calls / peak) * 82) : 0}%` }}>
                  <i style={{ height: `${h.calls ? (h.connected / h.calls) * 100 : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="hours-x" aria-hidden="true">
            {hours.map((h, i) => <span key={h.hour}>{hours.length <= 12 || i % 2 === 0 ? hourName(h.hour).toUpperCase() : ''}</span>)}
          </div>
        </Block>
      )}

      <Block title="Latest calls" scroll action={data.recent.length > 0 ? <Link href="/v2/calls">All calls</Link> : undefined}>
        {data.recent.length === 0 ? (
          <NextStep text="No calls in the last two days.">
            <Link href="/v2/dialer" className="link">Open the Dialer</Link>
          </NextStep>
        ) : data.recent.map((r) => {
          return (
            <div key={r.id} className="prow">
              <Avatar name={r.contact} size={28} />
              <div className="grow"><b><Who name={r.contact} /></b></div>
              <div className="w-[150px] max-sm:w-auto"><Result value={resultOf({ ...r, direction: r.direction.toLowerCase() })} /></div>
              <div className="num hidden w-12 sm:block">{r.seconds > 0 && r.result !== 'missed' ? formatDuration(r.seconds) : ''}</div>
              <div className="when num">{timeOf(r.at)}</div>
            </div>
          );
        })}
      </Block>
    </Dashboard>
  );
}
