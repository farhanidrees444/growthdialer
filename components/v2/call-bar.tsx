'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Grip, Mic, MicOff, Pause, Phone, PhoneOff, Play } from 'lucide-react';
import { usePhone } from '@/components/v2/phone';
import { Flag } from '@/components/v2/phone-number';
import { callsWith } from '@/components/v2/lead';
import { useCalls } from '@/components/v2/use-calls';
import { Avatar, ago, dispositionLabel, RESULT_STYLE } from '@/components/v2/ui';
import { endText, talkSeconds } from '@/lib/v2/engine/machine';
import { formatDuration } from '@/lib/v2/call-view';
import { phoneInfo, timeThere } from '@/lib/v2/phone-info';
import { isTyping, keysBlocked } from '@/components/v2/nav-context';

export const KEYS: Array<[string, string]> = [
  ['1', ''], ['2', 'ABC'], ['3', 'DEF'], ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'], ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ'], ['*', ''], ['0', '+'], ['#', ''],
];

/** The last time you spoke or tried, in one line, so you know who is calling before you answer. */
function LastTime({ number }: { number: string }) {
  const { calls } = useCalls(90);
  const [openedAt] = useState(() => Date.now());
  const last = callsWith(calls, number).find((c) => openedAt - new Date(c.at).getTime() > 60_000);
  if (!last) return null;
  const label = dispositionLabel(last.disposition) ?? RESULT_STYLE[last.result].label;
  return <p className="cb-last"><b>{label}</b> {ago(last.at).toLowerCase()}.{last.notes || last.summary ? ` ${(last.notes || last.summary)!.slice(0, 120)}` : ''}</p>;
}

/** The floating call card on every page but the Dialer: ringing, the live call, and how it ended. */
export function CallBar() {
  const { state, answer, decline, hangup, toggleMute, toggleHold, sendDigit, waiting } = usePhone();
  const reduce = useReducedMotion();
  const call = state.call;
  const [now, setNow] = useState(0);
  const [keypad, setKeypad] = useState(false);

  const phase = call?.phase;
  useEffect(() => {
    if (!phase || phase === 'ended') return undefined;
    queueMicrotask(() => setNow(Date.now()));
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [phase]);
  useEffect(() => { if (!call || call.phase === 'ended') queueMicrotask(() => setKeypad(false)); }, [call]);

  // A answers and D declines while it rings.
  useEffect(() => {
    if (phase !== 'ringing') return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || keysBlocked()) return;
      const k = e.key.toLowerCase();
      if (k === 'a') { e.preventDefault(); answer(); } else if (k === 'd') { e.preventDefault(); decline(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, answer, decline]);

  const info = phoneInfo(call?.number);
  const name = call?.name?.trim() || null;
  const talking = phase === 'active' || phase === 'held';
  const status = !call ? '' :
    phase === 'ringing' ? 'Incoming call' : phase === 'dialing' ? 'Calling' : phase === 'held' ? 'On hold' : phase === 'active' ? 'On a call' : endText(call.endReason);
  const right = !call ? '' :
    talking || (phase === 'ended' && call.answeredAt) ? formatDuration(talkSeconds(call, now || call.answeredAt || 0))
      : phase === 'ringing' || phase === 'dialing' ? `Ringing ${Math.max(0, Math.floor(((now || call.startedAt) - call.startedAt) / 1000))} sec` : '';
  const time = timeThere(info.timeZone);

  return (
    <AnimatePresence>
      {call && (
        <motion.section
          key="call" role="dialog" aria-label={status} aria-live="polite" className="cb" data-phase={phase}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? { opacity: 0 } : { opacity: 0, y: -16 }}
          transition={{ duration: 0.2, ease: [0.2, 0.7, 0.2, 1] }}
        >
          <div className="cb-head">
            <div className="cb-top"><span>{status}</span><span className="num">{right}</span></div>
            <div className="flex items-center gap-3.5">
              <Avatar name={name} size={52} />
              <div className="min-w-0">
                <div className="cb-name">{name ?? info.text}</div>
                <div className="cb-sub"><Flag code={info.country} width={18} />{name && <span className="num">{info.text}</span>}<span>{[info.place, time].filter(Boolean).join(', ')}</span></div>
              </div>
            </div>
          </div>

          {phase !== 'ended' && (
            <div className="cb-body">
              {phase === 'ringing' && <LastTime number={call.number} />}
              {phase === 'ringing' && (
                <div className="flex gap-2.5">
                  <button type="button" onClick={decline} className="btn btn-xl flex-1" style={{ color: 'var(--bad)' }}><PhoneOff size={17} aria-hidden="true" />Decline<kbd>D</kbd></button>
                  <button type="button" onClick={answer} className="btn btn-xl btn-answer" style={{ flex: 1.3 }}><Phone size={17} aria-hidden="true" />Answer<kbd>A</kbd></button>
                </div>
              )}
              {phase === 'dialing' && <button type="button" onClick={hangup} className="btn btn-xl btn-wide" style={{ color: 'var(--bad)' }}><PhoneOff size={17} aria-hidden="true" />Cancel call</button>}
              {talking && (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    <button type="button" aria-pressed={call.muted} onClick={toggleMute} className="btn btn-lg">{call.muted ? <MicOff size={16} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}{call.muted ? 'Unmute' : 'Mute'}</button>
                    <button type="button" aria-pressed={phase === 'held'} onClick={toggleHold} className="btn btn-lg">{phase === 'held' ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}{phase === 'held' ? 'Resume' : 'Hold'}</button>
                    <button type="button" aria-pressed={keypad} aria-expanded={keypad} onClick={() => setKeypad((k) => !k)} className="btn btn-lg"><Grip size={16} aria-hidden="true" />Keypad</button>
                  </div>
                  {keypad && <Keypad onKey={sendDigit} />}
                  {waiting && (
                    <div role="status" className="note">
                      <b>Another call: <span className="num">{phoneInfo(waiting.number).text}</span></b>
                      <span className="mute block">Stay on this call. They go to your forwarding phone or voicemail, and show in Inbox.</span>
                    </div>
                  )}
                  <button type="button" onClick={hangup} className="btn btn-xl btn-end btn-wide"><PhoneOff size={17} aria-hidden="true" />End call</button>
                </>
              )}
            </div>
          )}
        </motion.section>
      )}
    </AnimatePresence>
  );
}

export function Keypad({ onKey }: { onKey: (key: string) => void }) {
  return (
    <div className="keypad">
      {KEYS.map(([k, letters]) => <button key={k} type="button" className="btn" onClick={() => onKey(k)}><b>{k}</b>{letters && <small>{letters}</small>}</button>)}
    </div>
  );
}
