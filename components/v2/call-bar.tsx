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
      {!ready && <button type="button" onClick={reconnect} className="ml-auto text-[13px] font-semibold text-[var(--accent-text)] underline">Retry</button>}
    </div>
  );
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
const WAVE = [10, 18, 12, 24, 16, 28, 11, 22, 26, 14, 20, 12, 27, 17, 23, 10, 19, 25, 13, 21, 15, 26, 11, 18, 22, 12, 16, 9];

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
    call.phase === 'ended' ? (call.endReason === 'completed' ? 'var(--mute)' : 'var(--bad)') : 'var(--accent-text)';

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
          className={`glass fixed bottom-5 right-5 z-50 w-[360px] max-w-[calc(100vw-24px)] rounded-[22px] border p-5 ${call.phase === 'ringing' ? 'ring' : ''}`}
          style={{
            borderColor: call.phase === 'ended' ? 'var(--line-strong)' : 'var(--accent-line)',
            boxShadow: '0 30px 80px -20px rgba(0,0,0,.9), 0 0 60px -18px rgba(106,90,240,.9), inset 0 1px 0 rgba(255,255,255,.08)',
          }}
        >
          <div className="flex items-center gap-2 text-[13px] font-semibold" style={{ color: statusColor }}>
            <span aria-hidden="true" className={call.phase === 'ringing' || call.phase === 'active' ? 'pulse' : ''} style={{ width: 8, height: 8, borderRadius: '50%', background: statusColor }} />
            {status}
            {(call.phase === 'active' || call.phase === 'held' || (call.phase === 'ended' && call.answeredAt)) && (
              <span className="num ml-auto text-lg text-white">{formatDuration(talkSeconds(call, now || call.answeredAt || 0))}</span>
            )}
          </div>
          <div className="mt-2.5 truncate text-[26px] font-bold leading-tight" style={{ fontFamily: 'var(--display)', letterSpacing: '-.02em' }}>{title}</div>
          {call.name?.trim() && <div className="num text-sm text-[var(--mute)]">{call.number}</div>}
          {call.phase === 'active' && !call.muted && (
            <div aria-hidden="true" className="wave mt-3">
              {WAVE.map((h, i) => <span key={i} style={{ height: h, animationDelay: `${i * 55}ms` }} />)}
            </div>
          )}

          {call.phase === 'ringing' && (
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button type="button" onClick={decline} className="btn btn-danger">Decline</button>
              <button type="button" onClick={answer} className="btn btn-success">Accept</button>
            </div>
          )}

          {call.phase === 'dialing' && (
            <button type="button" onClick={hangup} className="btn btn-danger mt-4 w-full">Cancel call</button>
          )}

          {(call.phase === 'active' || call.phase === 'held') && (
            <>
              <div className="mt-4 grid grid-cols-3 gap-2">
                <button type="button" aria-pressed={call.muted} onClick={toggleMute} className="btn" style={call.muted ? { background: 'var(--accent-soft)', color: 'var(--accent-text)', borderColor: 'var(--accent-line)' } : undefined}>{call.muted ? 'Unmute' : 'Mute'}</button>
                <button type="button" aria-pressed={call.phase === 'held'} onClick={toggleHold} className="btn" style={call.phase === 'held' ? { background: 'var(--accent-soft)', color: 'var(--accent-text)' } : undefined}>{call.phase === 'held' ? 'Resume' : 'Hold'}</button>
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
              <button type="button" onClick={hangup} className="btn btn-danger mt-3 w-full">End call</button>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
