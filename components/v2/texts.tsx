'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, CheckCheck, CircleAlert, Send } from 'lucide-react';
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

/** One conversation: what was said, and a box to reply. */
export function Conversation({ number, name, onSent }: { number: string; name: string; onSent: () => void }) {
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
    const n = messages?.length ?? 0;
    if (n !== count.current) { count.current = n; end.current?.scrollIntoView({ block: 'end' }); }
  }, [messages]);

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

  return (
    <div className="convo">
      <div className="convo-scroll" role="log" aria-label={`Texts with ${name}`}>
        {!messages ? <span className="skel" style={{ width: '55%', height: 38, borderRadius: 14 }} />
          : messages.length === 0 ? <p className="mute m-0">No texts with {name} yet. Write the first one below.</p>
          : messages.map((m, i) => {
            const day = dayOf(m.created_at);
            return (
              <div key={m.id} className="contents">
                {(i === 0 || dayOf(messages[i - 1].created_at) !== day) && <div className="convo-day">{day}</div>}
                <div className={`bub ${m.direction === 'outgoing' ? 'me' : ''}`}>
                  <p>{m.body}</p>
                  <small className="num">{clock(m.created_at)}<Mark m={m} /></small>
                </div>
              </div>
            );
          })}
        <div ref={end} />
      </div>
      {optedOut ? <p className="convo-note" role="status">{name} asked not to be texted. They can text START to hear from you again.</p> : (
        <form className="convo-box" onSubmit={(e) => { e.preventDefault(); void send(); }}>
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
