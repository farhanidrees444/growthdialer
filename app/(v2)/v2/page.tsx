'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { formatDuration, type DaySummary } from '@/lib/v2/call-view';

interface HomeData {
  timeZone: string;
  summary: DaySummary;
  recent: Array<{ id: string; contact: string; company: string | null; direction: string; result: string; disposition: string | null; seconds: number; at: string }>;
  needsReply: Array<{ id: string; contact: string; type: string; at: string }>;
  callbacks: Array<{ id: string; name: string; company: string | null; due: string }>;
  setup?: { hasNumber: boolean; hasLeads: boolean };
}

const RESULT: Record<string, { label: string; color: string }> = {
  connected: { label: 'Connected', color: 'var(--ok)' },
  missed: { label: 'Missed', color: 'var(--bad)' },
  voicemail: { label: 'Voicemail', color: 'var(--wait)' },
  no_answer: { label: 'No answer', color: 'var(--mute)' },
};

function greeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function timeOf(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function ago(iso: string): string {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  const hr = Math.round(min / 60);
  return hr < 24 ? `${hr} hr ago` : `${Math.round(hr / 24)} d ago`;
}

function Stat({ label, value, sub, index }: { label: string; value: string; sub: string; index: number }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className="card flex flex-col gap-1.5 px-5 py-[18px]"
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: index * 0.07, ease: [0.2, 0.7, 0.2, 1] }}
    >
      <div className="text-[13px] text-[var(--mute)]">{label}</div>
      <div className="num text-[28px] font-bold leading-tight">{value}</div>
      <div className="text-[13px] text-[var(--mute)]">{sub}</div>
    </motion.div>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="px-5 pb-5 text-sm text-[var(--mute)]">{text}</div>;
}

export default function HomePage() {
  const reduce = useReducedMotion();
  const [data, setData] = useState<HomeData | null>(null);
  const [failed, setFailed] = useState(false);
  // Greeting and date depend on the viewer's clock, so they render after mount.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { queueMicrotask(() => setNow(new Date())); }, []);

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
    void load();
    const timer = window.setInterval(() => void load(), 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const s = data?.summary;
  // Show the working day; if calls happened outside it, show all 24 hours.
  const allHours = s?.byHour ?? [];
  const offHours = allHours.some((h) => h.calls > 0 && (h.hour < 8 || h.hour > 21));
  const hours = offHours ? allHours : allHours.filter((h) => h.hour >= 8 && h.hour <= 21);
  const needsSetup = data?.setup ? !data.setup.hasNumber || !data.setup.hasLeads : false;
  const peak = Math.max(1, ...hours.map((h) => h.calls));
  const best = hours.reduce((a, b) => (b.connected > a.connected ? b : a), hours[0] ?? { hour: 0, calls: 0, connected: 0 });
  const hourLabel = (h: number) => `${((h + 11) % 12) + 1} ${h < 12 ? 'AM' : 'PM'}`;

  return (
    <div className="flex flex-col gap-6">
      <header
        className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#e0e3fb] px-6 py-[22px]"
        style={{ background: 'radial-gradient(600px 160px at 0% 0%, #e9ebff, transparent), #ffffff' }}
      >
        <div className="min-w-0 flex-1 basis-80">
          <h1 className="m-0 text-2xl font-bold">{now ? greeting(now.getHours()) : 'Welcome back'}</h1>
          <div className="mt-1 text-sm text-[var(--mute)]">
            {now ? now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }) : ' '}
            {data ? `. ${data.callbacks.length} ${data.callbacks.length === 1 ? 'callback' : 'callbacks'} due today.` : ''}
          </div>
        </div>
        <Link href="/v2/leads/import" className="btn no-underline">Import leads</Link>
        <Link href="/v2/dialer" className="btn btn-primary no-underline">Start dialing</Link>
      </header>

      {needsSetup && data?.setup && (
        <section className="card px-6 py-5" aria-labelledby="setup-title">
          <h2 id="setup-title" className="m-0 text-base font-semibold">Two steps before your first call</h2>
          <ol className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
            {[
              { done: data.setup.hasNumber, title: 'Get a phone number', text: 'People see this number when you call, and can call you back on it.', href: '/v2/numbers', action: 'Get a number' },
              { done: data.setup.hasLeads, title: 'Add the people you want to call', text: 'Import a list, or type a number straight into the Dialer.', href: '/v2/leads/import', action: 'Import leads' },
            ].map((step, i) => (
              <li key={step.title} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--line)] px-4 py-3">
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold"
                  style={step.done ? { background: 'var(--ok-soft)', color: 'var(--ok)' } : { background: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  {step.done ? '✓' : i + 1}
                </span>
                <span className="min-w-0 flex-1 basis-60">
                  <span className="block text-sm font-semibold">{step.title}{step.done ? <span className="sr-only"> (done)</span> : null}</span>
                  <span className="block text-[13px] text-[var(--mute)]">{step.text}</span>
                </span>
                {step.done
                  ? <span className="text-[13px] font-semibold text-[var(--ok)]">Done</span>
                  : <Link href={step.href} className="btn btn-primary no-underline">{step.action}</Link>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {failed && !data && (
        <div role="alert" className="card flex flex-wrap items-center gap-3 px-5 py-4 text-sm">
          <span className="flex-1">We could not load your numbers. Check your connection and try again.</span>
          <button type="button" className="btn" onClick={() => void load()}>Try again</button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat index={0} label="Calls today" value={s ? String(s.calls) : '–'} sub={s ? `${s.outgoing} outgoing · ${s.incoming} incoming` : 'Loading'} />
        <Stat index={1} label="Connected" value={s ? String(s.connected) : '–'} sub={s ? `${s.connectRate}% of calls` : 'Loading'} />
        <Stat index={2} label="Talk time" value={s ? formatDuration(s.talkSeconds) : '–'} sub={s ? `Average ${formatDuration(s.avgTalkSeconds)}` : 'Loading'} />
        <Stat index={3} label="Meetings booked" value={s ? String(s.meetings) : '–'} sub={s ? `${s.positive} positive results` : 'Loading'} />
      </div>

      <section className="card px-5 py-[18px]">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 className="m-0 flex-1 text-base font-semibold">Calls by hour</h2>
          <div className="text-[13px] text-[var(--mute)]">
            {best && best.connected > 0 ? `Best hour today: ${hourLabel(best.hour)} · ${best.connected} connected` : 'No connected calls yet today'}
          </div>
        </div>
        <div
          role="img"
          aria-label={`Calls per hour today, ${offHours ? 'midnight to midnight' : '8 AM to 9 PM'}. ${s?.calls ?? 0} calls in total.`}
          className="mt-3.5 flex h-[120px] items-end"
          style={{ gap: offHours ? 4 : 8 }}
        >
          {hours.map((h, i) => (
            <motion.div
              key={h.hour}
              title={`${hourLabel(h.hour)}: ${h.calls} calls, ${h.connected} connected`}
              className="flex-1 origin-bottom rounded-t-md"
              style={{
                height: `${Math.max(3, (h.calls / peak) * 100)}%`,
                background: h.calls ? 'linear-gradient(180deg, #818cf8, #4f46e5)' : 'var(--line)',
                opacity: h.connected || !h.calls ? 1 : 0.55,
              }}
              initial={reduce ? false : { scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ duration: 0.6, delay: 0.15 + i * 0.03, ease: [0.2, 0.7, 0.2, 1] }}
            />
          ))}
        </div>
        <div className="mt-2 flex justify-between text-xs text-[var(--mute)]">
          {offHours
            ? <><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>11 PM</span></>
            : <><span>8 AM</span><span>12 PM</span><span>4 PM</span><span>9 PM</span></>}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card overflow-x-auto">
          <div className="flex items-center px-5 py-4">
            <h2 className="m-0 flex-1 text-base font-semibold">Callbacks due today</h2>
            <Link href="/v2/dialer" className="text-sm font-semibold text-[var(--accent)]">Open in Dialer</Link>
          </div>
          {data && data.callbacks.length === 0 ? (
            <Empty text="No callbacks due. When you mark a call as Callback, it appears here on its day." />
          ) : (
            <table>
              <thead><tr><th>Lead</th><th>Company</th><th>Due</th></tr></thead>
              <tbody>
                {(data?.callbacks ?? []).map((c) => (
                  <tr key={c.id}><td className="font-semibold">{c.name}</td><td>{c.company ?? '—'}</td><td className="num">{timeOf(c.due)}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="card overflow-x-auto">
          <div className="flex items-center px-5 py-4">
            <h2 className="m-0 flex-1 text-base font-semibold">Needs a reply</h2>
            <Link href="/v2/inbox" className="text-sm font-semibold text-[var(--accent)]">Open Inbox</Link>
          </div>
          {data && data.needsReply.length === 0 ? (
            <Empty text="Nothing waiting. Missed calls and voicemail from the last two days show here." />
          ) : (
            <table>
              <thead><tr><th>From</th><th>Type</th><th>When</th></tr></thead>
              <tbody>
                {(data?.needsReply ?? []).map((n) => (
                  <tr key={n.id}>
                    <td className="font-semibold">{n.contact}</td>
                    <td className="font-semibold" style={{ color: n.type === 'Voicemail' ? 'var(--wait)' : 'var(--bad)' }}>{n.type}</td>
                    <td>{ago(n.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <section className="card overflow-x-auto">
        <div className="flex items-center px-5 py-4">
          <h2 className="m-0 flex-1 text-base font-semibold">Recent calls</h2>
          <Link href="/v2/calls" className="text-sm font-semibold text-[var(--accent)]">All calls</Link>
        </div>
        {data && data.recent.length === 0 ? (
          <Empty text="No calls in the last two days. Start dialing to see them here." />
        ) : (
          <table>
            <thead><tr><th>Contact</th><th>Direction</th><th>Result</th><th>Length</th><th>Time</th></tr></thead>
            <tbody>
              {(data?.recent ?? []).map((r) => {
                const result = RESULT[r.result] ?? RESULT.no_answer;
                return (
                  <tr key={r.id}>
                    <td className="font-semibold">{r.contact}</td>
                    <td>{r.direction}</td>
                    <td className="font-semibold" style={{ color: result.color }}>{result.label}</td>
                    <td className="num">{r.result === 'connected' ? formatDuration(r.seconds) : '—'}</td>
                    <td className="num">{timeOf(r.at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
