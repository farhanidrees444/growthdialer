'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { usePhone } from '@/components/v2/phone';
import { endText, talkSeconds } from '@/lib/v2/engine/machine';
import { formatDuration } from '@/lib/v2/call-view';

/** Line status chip shown in the sidebar on every page. */
export function LineStatus() {
  const { state, reconnect } = usePhone();
  const ready = state.line === 'ready';
  return (
    <div className="flex items-center gap-2 px-3 py-2 text-[13px] font-semibold" role="status" style={{ color: ready ? 'var(--ok)' : 'var(--wait)' }}>
      <span aria-hidden="true" className={ready ? 'pulse' : ''} style={{ width: 8, height: 8, borderRadius: '50%', background: ready ? 'var(--ok)' : 'var(--wait)' }} />
      {ready ? 'Line ready' : 'Connecting your line…'}
      {!ready && <button type="button" onClick={reconnect} className="ml-auto text-[13px] font-semibold text-[var(--accent)] underline">Retry</button>}
    </div>
  );
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

/** Floating call card: incoming ring, live call controls, and the end summary. */
export function CallBar() {
  const { state, answer, decline, hangup, toggleMute, toggleHold, sendDigit, waiting } = usePhone();
  const call = state.call;
  const [now, setNow] = useState(0);
  const [keypad, setKeypad] = useState(false);

  const phase = call?.phase;
  useEffect(() => {
    if (phase !== 'active' && phase !== 'held') return undefined;
    queueMicrotask(() => setNow(Date.now()));
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [phase]);
  useEffect(() => { if (!call || call.phase === 'ended') queueMicrotask(() => setKeypad(false)); }, [call]);

  const title = call ? (call.name?.trim() || call.number) : '';
  const status = !call ? '' :
    call.phase === 'ringing' ? 'Incoming call' :
    call.phase === 'dialing' ? 'Calling…' :
    call.phase === 'held' ? 'On hold' :
    call.phase === 'active' ? 'Connected' : endText(call.endReason);
  const statusColor = !call ? 'var(--mute)' :
    call.phase === 'active' ? 'var(--ok)' :
    call.phase === 'ended' ? (call.endReason === 'completed' ? 'var(--mute)' : 'var(--bad)') : 'var(--wait)';

  return (
    <AnimatePresence>
      {call && (
        <motion.div
          key="call"
          role="dialog"
          aria-label={status}
          aria-live="polite"
          initial={{ opacity: 0, y: 24, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.97 }}
          transition={{ duration: 0.22, ease: [0.2, 0.7, 0.2, 1] }}
          className="fixed bottom-5 right-5 z-50 w-[340px] max-w-[calc(100vw-24px)] rounded-2xl border border-[var(--line)] bg-white p-5"
          style={{ boxShadow: '0 20px 50px rgba(22,24,29,.22)' }}
        >
          <div className="flex items-center gap-2 text-[13px] font-semibold" style={{ color: statusColor }}>
            <span aria-hidden="true" className={call.phase === 'ringing' || call.phase === 'active' ? 'pulse' : ''} style={{ width: 8, height: 8, borderRadius: '50%', background: statusColor }} />
            {status}
            {(call.phase === 'active' || call.phase === 'held' || (call.phase === 'ended' && call.answeredAt)) && (
              <span className="num ml-auto text-base text-[var(--ink)]">{formatDuration(talkSeconds(call, now || call.answeredAt || 0))}</span>
            )}
          </div>
          <div className="mt-2 truncate text-xl font-bold">{title}</div>
          {call.name?.trim() && <div className="num text-sm text-[var(--mute)]">{call.number}</div>}

          {call.phase === 'ringing' && (
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button type="button" onClick={decline} className="btn" style={{ background: 'var(--bad)', borderColor: 'var(--bad)', color: '#fff' }}>Decline</button>
              <button type="button" onClick={answer} className="btn" style={{ background: 'var(--ok)', borderColor: 'var(--ok)', color: '#fff' }}>Accept</button>
            </div>
          )}

          {call.phase === 'dialing' && (
            <button type="button" onClick={hangup} className="btn mt-4 w-full" style={{ background: 'var(--bad)', borderColor: 'var(--bad)', color: '#fff' }}>Cancel call</button>
          )}

          {(call.phase === 'active' || call.phase === 'held') && (
            <>
              <div className="mt-4 grid grid-cols-3 gap-2">
                <button type="button" aria-pressed={call.muted} onClick={toggleMute} className="btn" style={call.muted ? { background: 'var(--accent-soft)', color: 'var(--accent)' } : undefined}>{call.muted ? 'Unmute' : 'Mute'}</button>
                <button type="button" aria-pressed={call.phase === 'held'} onClick={toggleHold} className="btn" style={call.phase === 'held' ? { background: 'var(--accent-soft)', color: 'var(--accent)' } : undefined}>{call.phase === 'held' ? 'Resume' : 'Hold'}</button>
                <button type="button" aria-expanded={keypad} onClick={() => setKeypad((k) => !k)} className="btn">Keypad</button>
              </div>
              {keypad && (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {KEYS.map((k) => <button key={k} type="button" className="btn num" onClick={() => sendDigit(k)}>{k}</button>)}
                </div>
              )}
              {waiting && (
                <div role="status" className="mt-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-[13px] leading-snug">
                  <span className="font-semibold">Another call: <span className="num">{waiting.number}</span></span>
                  <span className="block text-[var(--mute)]">Stay on this call. They go to your forwarding phone or voicemail, and show in Inbox.</span>
                </div>
              )}
              <button type="button" onClick={hangup} className="btn mt-3 w-full" style={{ background: 'linear-gradient(180deg, #d9463b, #c0362c)', borderColor: 'var(--bad)', color: '#fff', boxShadow: '0 6px 16px rgba(192,54,44,.28)' }}>End call</button>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Quick dial box (until the new Dialer page replaces it). */
export function QuickDial() {
  const { state, dial } = usePhone();
  const [number, setNumber] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const live = Boolean(state.call && state.call.phase !== 'ended');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!number.trim() || busy) return;
    setBusy(true);
    setError(null);
    const result = await dial(number.trim());
    if (!result.ok) setError(result.error);
    setBusy(false);
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 px-3 py-3">
      <label htmlFor="v2-quick-dial" className="text-[13px] font-semibold">Quick call</label>
      <input
        id="v2-quick-dial"
        type="tel"
        inputMode="tel"
        value={number}
        onChange={(e) => setNumber(e.target.value)}
        placeholder="+1 555 123 4567"
        className="num min-h-11 rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
      />
      <button type="submit" className="btn btn-primary" disabled={busy || live || state.line !== 'ready' || !number.trim()}>
        {busy ? 'Checking…' : 'Call'}
      </button>
      {error && <div role="alert" className="text-[13px] text-[var(--bad)]">{error}</div>}
    </form>
  );
}
