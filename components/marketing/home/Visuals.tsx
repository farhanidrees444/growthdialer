'use client';

import { Check, Mail, PhoneIncoming, Play } from 'lucide-react';
import { useCycle } from '@/components/marketing/v2/motion';

/** Small pictures of the app with sample data, in the app's own look. */

const LIST = [
  ['Dana Whitlock', 'Birch & Co, Reno'],
  ['Luis Ferreira', 'Ferreira Tile, Miami'],
  ['Hannah Boyd', 'Boyd Interiors, Tulsa'],
  ['Kofi Mensah', 'Mensah Motors, Dallas'],
  ['Ivy Tran', 'Tran Accounting, San Jose'],
] as const;
const RESULT = ['No answer', 'Interested', 'Voicemail', 'Call back', 'No answer'];

export function PowerList() {
  // One step more than the list, so the last call shows its result too.
  const { step, ref } = useCycle(LIST.length + 1, 2200);
  return (
    <div ref={ref} className="gd-app" role="img" aria-label="A list being called one person after another. Finished calls show their result.">
      <div className="gd-app-bar"><b>Dentists and trades, December</b><span>{step} of {LIST.length} called</span></div>
      {LIST.map(([name, about], i) => (
        <div key={name} className="gd-row" data-on={i === step || undefined} data-done={i < step || undefined}>
          <span className="gd-face">{name.split(' ').map((w) => w[0]).join('')}</span>
          <span className="gd-who"><b>{name}</b><small>{about}</small></span>
          <span className="gd-tag" data-good={i < step && RESULT[i] === 'Interested' ? true : undefined}>{i < step ? RESULT[i] : i === step ? 'Calling' : 'Next'}</span>
        </div>
      ))}
    </div>
  );
}

/** The call as it sounds: who speaks (you, them), how loud, and the pauses between. Fixed, so server and browser draw the same. */
const TURNS: [them: boolean, loud: number[]][] = [
  [true, [3, 9, 14, 7, 2]],
  [false, [4, 12, 19, 21, 13, 6, 2, 8, 17, 20, 15, 9, 4]],
  [true, [6, 11, 5, 2]],
  [false, [5, 14, 10, 18, 22, 16, 8, 3]],
  [true, [2, 7, 15, 21, 18, 11, 13, 19, 16, 9, 5, 2, 6, 14, 17, 8, 3]],
  [false, [7, 13, 4]],
  [true, [4, 10, 18, 14, 6, 2]],
  [false, [3, 11, 16, 19, 12, 5, 9, 4]],
];
const TRACK = TURNS.flatMap(([them, loud], t) => loud.map((h, i) => ({ them, h, x: (TURNS.slice(0, t).reduce((n, [, l]) => n + l.length + 1, 0) + i) * 4.5 })));

export function CallRecord() {
  return (
    <div className="gd-app" role="img" aria-label="A finished call with its recording, transcript, summary and next step.">
      <div className="gd-app-bar"><b>Maya Ortiz, Ridge Dental</b><span>4 min 12 s</span></div>
      <div className="gd-track">
        <span className="gd-play"><Play size={15} fill="currentColor" /></span>
        <svg viewBox="0 0 320 52" preserveAspectRatio="none">
          {TRACK.map((b, i) => <rect key={i} x={b.x} width={2.5} rx={1.25} height={b.h} y={b.them ? 28 : 24 - b.h} fill={b.them ? 'var(--live)' : 'var(--violet)'} />)}
        </svg>
      </div>
      <div className="gd-lines">
        <p><b>You</b>Who picks up when your front desk is busy?</p>
        <p><b>Maya</b>Nobody. What would twelve seats cost?</p>
      </div>
      <div className="gd-sum">
        <p><b>Summary</b>Calls go unanswered when the front desk is busy. Maya asked for a price.</p>
        <p><b>Next step</b>Send the price for twelve seats.</p>
      </div>
    </div>
  );
}

const MISSED = [
  { who: 'Receptionist', text: 'Hi, I’m an automated assistant. Nobody is free right now. What are you calling about?' },
  { who: 'Caller', text: 'It’s Ben from Alder Clinic. I’d like to change my order.' },
  { who: 'Receptionist', text: 'Got it, Ben. When is a good time to call you back?' },
  { who: 'Caller', text: 'Tomorrow at ten.' },
];

export function MissedCall() {
  const { step, ref } = useCycle(MISSED.length + 3, 1700);
  const done = step >= MISSED.length;
  return (
    <div ref={ref} className="gd-app" role="img" aria-label="The receptionist answers a missed call and leaves a message in the Inbox.">
      <div className="gd-app-bar"><b><PhoneIncoming size={15} /> Incoming call</b><span>{done ? 'Ended' : 'Receptionist answered'}</span></div>
      <div className="gd-lines gd-lines-tall">
        {MISSED.map((l, i) => <p key={l.text} data-hidden={i > step + 1 || undefined}><b>{l.who}</b>{l.text}</p>)}
      </div>
      <div className="gd-msg" data-hidden={!done || undefined}>
        <Mail size={17} />
        <p><b>New message from Ben, Alder Clinic</b>Wants to change an order. Call back tomorrow at 10.</p>
      </div>
    </div>
  );
}

const NUMBERS = [
  { n: '(415) 555-0132', rate: 14, say: 'Good', tone: 'ok' },
  { n: '(720) 555-0184', rate: 9, say: 'Watch', tone: 'wait' },
  { n: '(212) 555-0119', rate: 3, say: 'Let it rest', tone: 'bad' },
];

export function NumberCare() {
  return (
    <div className="gd-app" role="img" aria-label="Three phone numbers with how often people pick up on each.">
      {NUMBERS.map((x) => (
        <div key={x.n} className="gd-num">
          <b>{x.n}</b><span data-tone={x.tone}>{x.say}</span>
          <i><em data-tone={x.tone} style={{ width: `${x.rate}%` }} /></i>
          <small>{x.rate} of the last 100 calls picked up</small>
        </div>
      ))}
    </div>
  );
}

const PLACES = [
  { city: 'New York', at: 10.5, time: '10:30 AM' },
  { city: 'Denver', at: 8.5, time: '8:30 AM' },
  { city: 'Los Angeles', at: 7.5, time: '7:30 AM' },
];

export function CallHours() {
  return (
    <div className="gd-app" role="img" aria-label="The same moment in three cities. New York and Denver can be called, Los Angeles is still before 8 AM.">
      {PLACES.map((p) => {
        const open = p.at >= 8 && p.at < 21;
        return (
          <div key={p.city} className="gd-hour">
            <b>{p.city}</b><span data-tone={open ? 'ok' : 'bad'}>{open ? <><Check size={13} strokeWidth={3} /> Can be called</> : 'Too early'}</span>
            <i><em /><u data-tone={open ? 'ok' : 'bad'} style={{ left: `${(p.at / 24) * 100}%` }} /></i>
            <small>{p.time} there</small>
          </div>
        );
      })}
    </div>
  );
}
