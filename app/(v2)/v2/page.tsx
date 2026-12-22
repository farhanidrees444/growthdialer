'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Phone } from 'lucide-react';
import { formatDuration, type DaySummary } from '@/lib/v2/call-view';
import { homeHeadline, hourName, setupSteps, type SetupState } from '@/lib/v2/home-view';
import { Badge, LoadError, PageHeader, type Tone } from '@/components/v2/ui';
import { Block, Dashboard, NextStep } from '@/components/v2/templates';

interface HomeData {
  timeZone: string;
  summary: DaySummary;
  recent: Array<{ id: string; contact: string; company: string | null; direction: string; result: string; disposition: string | null; seconds: number; at: string }>;
  needsReply: Array<{ id: string; contact: string; type: string; at: string }>;
  callbacks: Array<{ id: string; name: string; company: string | null; due: string }>;
  setup?: SetupState;
}

const RESULT: Record<string, { label: string; tone: Tone }> = {
  connected: { label: 'Connected', tone: 'ok' },
  missed: { label: 'Missed', tone: 'bad' },
  voicemail: { label: 'Voicemail', tone: 'wait' },
  no_answer: { label: 'No answer', tone: 'mute' },
};

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toLowerCase();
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
  const [line1, line2] = s && data ? homeHeadline(s, data.needsReply.length, data.callbacks.length) : ['', ''];

  const header = (
    <PageHeader title="Home" sub={today}>
      {!firstRun && <Link href="/v2/dialer" className="btn btn-primary no-underline"><Phone size={15} aria-hidden="true" />Start dialing</Link>}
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
    return (
      <Dashboard header={header}>
        <h2 className="lead-line">Three steps to your first call.<span>It takes about five minutes.</span></h2>
        <ol className="steps">
          {setup.steps.map((step) => {
            const now = step.key === setup.next?.key;
            return (
              <li key={step.key} className={step.done ? 'done' : now ? 'now' : ''}>
                <div className="grow">
                  <div className="t1 font-semibold">{step.title}{step.done ? <span className="sr-only"> (done)</span> : null}</div>
                  {!step.done && <div className="text-[13px] text-[var(--mute)]">{step.text}</div>}
                </div>
                {now && <Link href={step.href} className="btn btn-primary no-underline">{step.action}</Link>}
              </li>
            );
          })}
        </ol>
      </Dashboard>
    );
  }

  const side = (
    <>
      <Block title="Call back today">
        {data.callbacks.length === 0
          ? <NextStep text="Nobody is due. Mark a call as Call back and it shows here on its day." />
          : data.callbacks.map((c) => (
              <div key={c.id} className="lrow">
                <div className="grow">
                  <div className="t1">{c.name}</div>
                  <div className="t2">{timeOf(c.due)}{c.company ? `, ${c.company}` : ''}</div>
                </div>
                <Link href={`/v2/dialer?lead=${c.id}`} className="btn btn-icon no-underline" aria-label={`Call ${c.name}`} title="Call"><Phone size={15} aria-hidden="true" /></Link>
              </div>
            ))}
      </Block>
      <Block title="Waiting for a call back" action={data.needsReply.length > 0 ? <Link href="/v2/inbox">Open Inbox</Link> : undefined}>
        {data.needsReply.length === 0
          ? <NextStep text="Nobody is waiting. Missed calls and voicemail show here." />
          : data.needsReply.map((n) => (
              <div key={n.id} className="lrow">
                <div className="grow">
                  <div className="t1">{n.contact}</div>
                  <div className="t2">{n.type === 'Voicemail' ? 'Voicemail' : 'Missed call'}, {ago(n.at)}</div>
                </div>
              </div>
            ))}
      </Block>
    </>
  );

  return (
    <Dashboard header={header} side={side}>
      <h2 className="lead-line">{line1}{line2 && <span>{line2}</span>}</h2>

      {s && (
        <div className="stats">
          <div><div className="n num">{s.calls}</div><div className="l">Calls today</div></div>
          <div><div className="n num">{s.connected}</div><div className="l">Conversations{s.calls > 0 ? `, ${s.connectRate}% of calls` : ''}</div></div>
          <div><div className="n num">{formatDuration(s.talkSeconds)}</div><div className="l">Talk time</div></div>
          <div><div className="n num">{s.meetings}</div><div className="l">Meetings booked</div></div>
        </div>
      )}

      {s && s.calls > 0 && (
        <Block title="Calls and pickups by hour" action={<span className="flex gap-4"><span className="key">Calls</span><span className="key v">Picked up</span></span>}>
          <div className="hours" role="img" aria-label={`Calls per hour today. ${s.calls} calls, ${s.connected} picked up.`}>
            {hours.map((h) => (
              <div key={h.hour} className="col" title={`${hourName(h.hour)}: ${h.calls} calls, ${h.connected} picked up`}>
                {h.calls > 0 && hours.length <= 16 && <div className="cap num">{h.connected} of {h.calls}</div>}
                <div className="bar" style={{ height: `${h.calls ? Math.max(6, (h.calls / peak) * 78) : 0}%` }}>
                  <i style={{ height: `${h.calls ? (h.connected / h.calls) * 100 : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="hours-x" aria-hidden="true">
            {hours.map((h, i) => <span key={h.hour}>{hours.length <= 12 || i % 2 === 0 ? hourName(h.hour) : ''}</span>)}
          </div>
        </Block>
      )}

      <Block title="Latest calls" scroll action={data.recent.length > 0 ? <Link href="/v2/calls">All calls</Link> : undefined}>
        {data.recent.length === 0 ? (
          <NextStep text="No calls in the last two days.">
            <Link href="/v2/dialer" className="link">Open the Dialer</Link>
          </NextStep>
        ) : data.recent.map((r) => {
          const result = RESULT[r.result] ?? RESULT.no_answer;
          return (
            <div key={r.id} className="lrow">
              <div className="grow"><div className="t1">{r.contact}</div>{r.company && <div className="t2">{r.company}</div>}</div>
              <div className="w-[118px]"><Badge tone={result.tone}>{result.label}</Badge></div>
              <div className="num hidden w-12 text-right sm:block">{r.result === 'connected' ? formatDuration(r.seconds) : ''}</div>
              <div className="num w-[70px] text-right text-[var(--mute)]">{timeOf(r.at)}</div>
            </div>
          );
        })}
      </Block>
    </Dashboard>
  );
}
