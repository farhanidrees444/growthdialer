'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, CheckCheck, CircleAlert, PhoneIncoming, PhoneMissed, PhoneOutgoing, Send, Voicemail } from 'lucide-react';
import type { CallItem } from '@/components/v2/use-calls';
import { formatDuration } from '@/lib/v2/call-view';
import type { TextRow, TextThread } from '@/lib/v2/texting-rules';
import { MAX_TEXT_LENGTH } from '@/lib/v2/texting-rules';

/** Text threads, refreshed every 20 seconds. `available` is false until texting is switched on for the app. */
export function useTexts() {
  const [threads, setThreads] = useState<TextThread[] | null>(null);
  const [available, setAvailable] = useState(false);
  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/v2/texts', { credentials: 'same-origin' });
      if (!res.ok) return;
      const data = (await res.json()) as { available: boolean; threads: TextThread[] };
      setAvailable(data.available);
      setThreads(data.threads ?? []);
    } catch { /* keep what we have */ }
  }, []);
  useEffect(() => {
    queueMicrotask(() => void load());
    const timer = window.setInterval(() => void load(), 20_000);
    return () => window.clearInterval(timer);
  }, [load]);
  return { threads, available, unread: (threads ?? []).reduce((n, t) => n + t.unread, 0), reload: load };
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayOf = (iso: string) => {
  const d = new Date(iso);
  const gap = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000);
  return gap <= 0 ? 'Today' : gap === 1 ? 'Yesterday' : d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
};

function Mark({ m }: { m: TextRow }) {
  if (m.direction === 'incoming') return null;
  if (m.status === 'failed') return <span className="bub-state bad"><CircleAlert size={13} aria-hidden="true" />Not delivered</span>;
  if (m.status === 'delivered') return <span className="bub-state"><CheckCheck size={13} aria-hidden="true" />Delivered</span>;
  return <span className="bub-state"><Check size={13} aria-hidden="true" />{m.status === 'queued' ? 'Sending' : 'Sent'}</span>;
}

/** Ready lines for the moments that come up most. `first` is the person's first name, if we know it. */
export function quickReplies(first: string | null): Array<{ label: string; text: string }> {
  const hi = first ? `Hi ${first}, ` : 'Hi, ';
  return [
    { label: 'Missed you', text: `${hi}I just tried to call you. When is a good time to talk?` },
    { label: 'Follow up', text: `${hi}thanks for the call today. Here is what we agreed: ` },
    { label: 'Confirm a time', text: `${hi}confirming our call on ` },
  ];
}

function CallLine({ c }: { c: CallItem }) {
  const Icon = c.result === 'voicemail' ? Voicemail : c.result === 'missed' ? PhoneMissed : c.direction === 'incoming' ? PhoneIncoming : PhoneOutgoing;
  const what = c.result === 'voicemail' ? (c.direction === 'incoming' ? 'They left a voicemail' : 'You reached their voicemail')
    : c.result === 'missed' ? 'Missed call' : c.result === 'connected' ? (c.direction === 'incoming' ? 'They called you' : 'You called') : 'You called, no answer';
  return (
    <div className="convo-call" data-bad={c.result === 'missed'}>
      <Icon size={14} aria-hidden="true" />
      <span>{what}{c.result === 'connected' && c.seconds > 0 ? `, ${formatDuration(c.seconds)}` : ''}</span>
      <span className="num">{clock(c.at)}</span>
    </div>
  );
}

/** One conversation: calls and texts with one person in the order they happened, and a box to reply. */
export function Conversation({ number, name, calls, onSent }: { number: string; name: string; calls: CallItem[]; onSent: () => void }) {
  const [messages, setMessages] = useState<TextRow[] | null>(null);
  const [optedOut, setOptedOut] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const count = useRef(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/v2/texts?with=${encodeURIComponent(number)}`, { credentials: 'same-origin' });
      if (!res.ok) return;
      const data = (await res.json()) as { messages: TextRow[]; optedOut?: boolean };
      setMessages(data.messages ?? []);
      setOptedOut(data.optedOut === true);
    } catch { /* keep what we have */ }
  }, [number]);
  useEffect(() => {
    queueMicrotask(() => void load());
    const timer = window.setInterval(() => void load(), 8000);
    return () => window.clearInterval(timer);
  }, [load]);
  // Stay at the newest message when one arrives.
  useEffect(() => {
    if (!messages) return; // nothing is on screen yet
    const n = messages.length;
    const n2 = n + calls.length;
    if (n2 !== count.current) { count.current = n2; end.current?.scrollIntoView({ block: 'end' }); }
  }, [messages, calls.length]);

  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true); setError(null);
    try {
      const res = await fetch('/api/v2/texts', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to: number, body }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) { setError(data.error ?? 'We could not send that. Try again.'); return; }
      setDraft('');
      await load();
      onSent();
    } catch {
      setError('We could not send that. Check your connection and try again.');
    } finally {
      setSending(false);
    }
  };

  // Calls and texts in one line of time, oldest first.
  const items = [
    ...(messages ?? []).map((m) => ({ key: `t${m.id}`, at: m.created_at, text: m, call: null as CallItem | null })),
    ...(messages ? calls : []).map((c) => ({ key: `c${c.id}`, at: c.at, text: null as TextRow | null, call: c })),
  ].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
  const first = /^[A-Za-z][A-Za-z'-]+/.exec(name)?.[0] ?? null;

  return (
    <div className="convo">
      <div className="convo-scroll" role="log" aria-label={`Texts with ${name}`}>
        {!messages ? <span className="skel" style={{ width: '55%', height: 38, borderRadius: 14 }} />
          : items.length === 0 ? <p className="mute m-0">Nothing with {name} yet. Write the first text below.</p>
          : items.map((it, i) => {
            const day = dayOf(it.at);
            return (
              <div key={it.key} className="contents">
                {(i === 0 || dayOf(items[i - 1].at) !== day) && <div className="convo-day">{day}</div>}
                {it.call ? <CallLine c={it.call} /> : it.text && (
                  <div className={`bub ${it.text.direction === 'outgoing' ? 'me' : ''}`}>
                    <p>{it.text.body}</p>
                    <small className="num">{clock(it.text.created_at)}<Mark m={it.text} /></small>
                  </div>
                )}
              </div>
            );
          })}
        <div ref={end} />
      </div>
      {optedOut ? <p className="convo-note" role="status">{name} asked not to be texted. They can text START to hear from you again.</p> : (
        <form className="convo-box" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          {!draft && (
            <div className="flex flex-wrap gap-2" aria-label="Ready lines">
              {quickReplies(first).map((q) => <button key={q.label} type="button" className="btn btn-sm" onClick={() => { setDraft(q.text); document.getElementById('text-draft')?.focus(); }}>{q.label}</button>)}
            </div>
          )}
          <label htmlFor="text-draft" className="sr-only">Message to {name}</label>
          <textarea
            id="text-draft" value={draft} rows={2} maxLength={MAX_TEXT_LENGTH} placeholder="Write a text" className="field"
            onChange={(e) => { setDraft(e.target.value); setError(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(); } }}
          />
          <div className="flex items-center gap-3">
            {error ? <span role="alert" className="flex-1 text-[var(--bad)]">{error}{/Settings, Texting/.test(error) && <> <Link href="/v2/settings/texting" className="link">Open Texting settings</Link></>}</span>
              : <span className="mute flex-1 num">{draft.length > 160 ? `${draft.length} characters, sent as ${Math.ceil(draft.length / 153)} texts` : 'Enter sends, Shift and Enter starts a new line'}</span>}
            <button type="submit" className="btn btn-primary" disabled={sending || !draft.trim()}><Send size={15} aria-hidden="true" />{sending ? 'Sending…' : 'Send'}</button>
          </div>
        </form>
      )}
    </div>
  );
}
