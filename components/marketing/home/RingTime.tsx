'use client';

import { useState } from 'react';

/** Seconds a call rings before nobody answers. Said on the page, so anyone can check the sum. */
const RING = 25;

const words = (minutes: number) => {
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}`.trim();
};

export function RingTime() {
  const [calls, setCalls] = useState(150);
  const [answer, setAnswer] = useState(8);
  const unanswered = Math.round(calls * (1 - answer / 100));
  const one = (unanswered * RING) / 60;
  const five = (Math.ceil(unanswered / 5) * RING) / 60;

  return (
    <div className="gd-ring">
      <div className="gd-sliders">
        <label>
          <span>Calls you make in a day<output>{calls}</output></span>
          <input type="range" min={20} max={400} step={10} value={calls} onChange={(e) => setCalls(Number(e.target.value))} />
        </label>
        <label>
          <span>People who pick up, out of 100<output>{answer}</output></span>
          <input type="range" min={2} max={40} value={answer} onChange={(e) => setAnswer(Number(e.target.value))} />
        </label>
      </div>
      <div className="gd-bars" role="status">
        <div><p>One line at a time</p><b>{words(one)}</b><i style={{ width: '100%' }} /></div>
        <div data-five><p>Five lines at once</p><b>{words(five)}</b><i style={{ width: `${(five / one) * 100}%` }} /></div>
      </div>
      <p className="gd-small">The sum: every call nobody answers rings for {RING} seconds, and five ring together instead of one by one. Your own day will differ.</p>
    </div>
  );
}
