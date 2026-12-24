'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Phone, PhoneCall, PhoneOff, Voicemail } from 'lucide-react';

/** The dialer, playable on the website. People, companies and calls are made up; nothing is dialed. */

type Outcome = 'interested' | 'callback' | 'no';
const OUTCOMES: { value: Outcome; label: string }[] = [
  { value: 'interested', label: 'Interested' },
  { value: 'callback', label: 'Call back tomorrow' },
  { value: 'no', label: 'Not interested' },
];

interface Round {
  people: { name: string; about: string }[];
  /** Who picks up, and when. */
  winner: number;
  pickAt: number;
  /** Lines that reach a voicemail before that. */
  voicemail: Record<number, number>;
  talk: { you?: boolean; text: string }[];
  notes: Record<Outcome, { summary: string; next: string }>;
}

const ROUNDS: Round[] = [
  {
    people: [
      { name: 'Aaron Webb', about: 'Tidewater Supply, Norfolk' },
      { name: 'Priya Raman', about: 'Copperline HVAC, Tucson' },
      { name: 'Maya Ortiz', about: 'Ridge Dental, Denver' },
      { name: 'Tom Keller', about: 'Keller Freight, Omaha' },
      { name: 'Lena Fischer', about: 'Harbor Optics, Portland' },
    ],
    winner: 2,
    pickAt: 4200,
    voicemail: { 1: 1900, 4: 3200 },
    talk: [
      { text: 'Hello, this is Maya.' },
      { you: true, text: 'Hi Maya, Sam from Fieldline. Two minutes?' },
      { text: 'Just about. Go ahead.' },
      { you: true, text: 'Who picks up when your front desk is busy?' },
      { text: 'Nobody. What would twelve seats cost?' },
    ],
    notes: {
      interested: { summary: 'Nobody answers when the front desk is busy. Maya asked what twelve seats would cost.', next: 'Send the price for twelve seats.' },
      callback: { summary: 'Nobody answers when the front desk is busy. Maya was short on time and asked about price.', next: 'Call Maya tomorrow with the price for twelve seats.' },
      no: { summary: 'Maya asked about the price for twelve seats. Not a fit for now.', next: 'Nothing to do.' },
    },
  },
  {
    people: [
      { name: 'Grace Lindqvist', about: 'Northgate Realty, Boise' },
      { name: 'Omar Haddad', about: 'Haddad Roofing, Tampa' },
      { name: 'Beth Nolan', about: 'Pinecrest Pools, Austin' },
      { name: 'Victor Chen', about: 'Lumen Print, Seattle' },
      { name: 'Ruth Adeyemi', about: 'Adeyemi Legal, Atlanta' },
    ],
    winner: 1,
    pickAt: 3400,
    voicemail: { 3: 1700 },
    talk: [
      { text: 'Haddad Roofing, Omar speaking.' },
      { you: true, text: 'Hi Omar, Sam from Fieldline. Bad time?' },
      { text: 'I’m on a roof. Is it quick?' },
      { you: true, text: 'Very. Do you book estimates by hand?' },
      { text: 'Every one. Try me tomorrow at nine.' },
    ],
    notes: {
      interested: { summary: 'Omar books every estimate by hand. He was on a job and wants to talk tomorrow at nine.', next: 'Call Omar at nine and show him the booking page.' },
      callback: { summary: 'Omar books every estimate by hand. He was on a roof and could not talk.', next: 'Call Omar tomorrow at nine.' },
      no: { summary: 'Omar books estimates by hand and has no time to change it now.', next: 'Nothing to do.' },
    },
  },
];

const LANE = 66;
const GAP = 10;
const HEIGHT = LANE * 5 + GAP * 4;
const TICK = 200;
const LINE_EVERY = 1900;

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const initials = (name: string) => name.split(' ').map((w) => w[0]).join('');

export function DialerDemo() {
  const [round, setRound] = useState(0);
  const [t, setT] = useState(0);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [seen, setSeen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  // Runs only while it can be seen.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!seen || outcome) return;
    const id = window.setInterval(() => { if (!document.hidden) setT((v) => v + TICK); }, TICK);
    return () => window.clearInterval(id);
  }, [seen, outcome]);

  const r = ROUNDS[round];
  const talking = t >= r.pickAt;
  const person = r.people[r.winner];
  const said = talking ? r.talk.slice(0, 1 + Math.floor((t - r.pickAt) / LINE_EVERY)) : [];

  const next = () => {
    setOutcome(null);
    setT(0);
    setRound((v) => (v + 1) % ROUNDS.length);
    panel.current?.focus({ preventScroll: true });
  };

  const lineOf = (i: number) => {
    if (talking) return i === r.winner ? 'talk' : r.voicemail[i] !== undefined ? 'voicemail' : 'over';
    return r.voicemail[i] !== undefined && t >= r.voicemail[i] ? 'voicemail' : 'ring';
  };

  return (
    <div ref={box} className="gd-stage" role="group" aria-label="Sample calling session you can try">
      {/* Only who picked up: the lines and the clock change too often to read out. */}
      <p className="sr-only" role="status">{talking && !outcome ? `${person.name} picked up. Choose how the call went.` : ''}</p>
      <ul className="gd-lanes">
        {r.people.map((p, i) => {
          const state = lineOf(i);
          return (
            <li key={p.name} className="gd-lane" data-state={state}>
              <span className="gd-face" aria-hidden="true">{initials(p.name)}</span>
              <span className="gd-who"><b>{p.name}</b><small>{p.about}</small></span>
              <span className="gd-state">
                {state === 'ring' && <><PhoneCall size={14} aria-hidden="true" />Ringing</>}
                {state === 'voicemail' && <><Voicemail size={14} aria-hidden="true" />Voicemail</>}
                {state === 'over' && <><PhoneOff size={14} aria-hidden="true" />Let go</>}
                {state === 'talk' && (outcome ? <><Check size={14} aria-hidden="true" />Done</> : <><Phone size={14} aria-hidden="true" />{clock(t - r.pickAt)}</>)}
              </span>
            </li>
          );
        })}
      </ul>

      <svg className="gd-wires" viewBox={`0 0 100 ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
        {r.people.map((p, i) => {
          const y = i * (LANE + GAP) + LANE / 2;
          return <path key={p.name} data-state={lineOf(i)} d={`M0 ${y} C 55 ${y}, 45 ${HEIGHT / 2}, 100 ${HEIGHT / 2}`} />;
        })}
      </svg>

      <div ref={panel} tabIndex={-1} className="gd-panel" data-on={talking}>
        {!talking && (
          <div className="gd-wait">
            <span className="gd-you"><i aria-hidden="true" />You</span>
            <p><b>Five lines ringing</b>Wait for a hello.</p>
          </div>
        )}
        {talking && !outcome && (
          <>
            <header><b>{person.name}</b><span className="gd-rec">On the line</span></header>
            <div className="gd-talk">
              {said.map((l) => <p key={l.text} data-you={l.you || undefined}><span className="sr-only">{l.you ? 'You: ' : `${person.name}: `}</span>{l.text}</p>)}
            </div>
            <div className="gd-ask">
              <span>How did it go?</span>
              <div>{OUTCOMES.map((o) => <button key={o.value} type="button" onClick={() => { setOutcome(o.value); panel.current?.focus({ preventScroll: true }); }}>{o.label}</button>)}</div>
            </div>
          </>
        )}
        {outcome && (
          <div className="gd-note" role="status">
            <span className="gd-saved"><Check size={15} strokeWidth={3} aria-hidden="true" />Saved: {OUTCOMES.find((o) => o.value === outcome)?.label}</span>
            <dl>
              <dt>Summary</dt><dd>{r.notes[outcome].summary}</dd>
              <dt>Next step</dt><dd>{r.notes[outcome].next}</dd>
            </dl>
            <button type="button" className="gd-next" onClick={next}>Call the next five<ArrowRight size={17} aria-hidden="true" /></button>
          </div>
        )}
      </div>
      <p className="gd-fine">A sample with made-up people. Five lines at once is part of <Link href="/pricing">Pro</Link>; summaries come with Growth and Pro. Every plan has the power dialer, which calls one person after another.</p>
    </div>
  );
}
