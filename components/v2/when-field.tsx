'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Select } from '@/components/v2/controls';
import { RESULTS, giveResult } from '@/components/v2/results';
import { phoneInfo } from '@/lib/v2/phone-info';
import { calendarFile, fieldTime, pickedTime, theirTime } from '@/lib/v2/when';

const inWords = (at: Date) => at.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** A date and time in your own time, with the same moment on their clock below it. */
export function WhenField({ id, label, value, onChange, number }: { id: string; label: string; value: string; onChange: (v: string) => void; number?: string | null }) {
  const [soonest] = useState(() => fieldTime(new Date()));
  const at = pickedTime(value), info = phoneInfo(number ?? '');
  const theirs = at ? theirTime(at, info.timeZone, Intl.DateTimeFormat().resolvedOptions().timeZone) : '';
  return (
    <div className="when">
      <label className="formrow" htmlFor={id}>{label}<input id={id} type="datetime-local" min={soonest} value={value} onChange={(e) => onChange(e.target.value)} className="field" /></label>
      <small aria-live="polite">{theirs ? <>For them it is <b>{theirs}</b>{info.place ? ` (${info.place})` : ''}</> : 'In your own time'}</small>
    </div>
  );
}

export function addToCalendar(m: { id: string; at: Date; who: string; number?: string | null }) {
  const url = URL.createObjectURL(new Blob([calendarFile(m)], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = 'meeting.ics'; a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Says that a meeting is saved, and offers it to the calendar. */
export function meetingSaved(m: { id: string; at: Date; who: string; number?: string | null }) {
  toast(`Meeting saved for ${inWords(m.at)}`, { duration: 10_000, action: { label: 'Add to calendar', onClick: () => addToCalendar(m) } });
}

/** Gives a talk its result afterwards. A meeting asks when it is first. */
export function ResultPick({ call, who, number, onPick }: { call: string; who: string; number?: string | null; onPick: (save: () => Promise<boolean>, value: string) => void }) {
  const [asking, setAsking] = useState(false);
  const [when, setWhen] = useState('');
  const pick = (value: string) => { if (value === 'meeting_booked') setAsking(true); else onPick(() => giveResult(call, value), value); };
  if (!asking) return <Select label={`Result for ${who}`} placeholder="Result" value="" onChange={pick} options={RESULTS} />;
  const at = pickedTime(when);
  return (
    <form className="when-ask" onSubmit={(e) => {
      e.preventDefault();
      onPick(async () => { const ok = await giveResult(call, 'meeting_booked', at); if (ok && at) meetingSaved({ id: call, at, who, number }); return ok; }, 'meeting_booked');
    }}>
      <WhenField id={`when-${call}`} label="When is the meeting?" value={when} onChange={setWhen} number={number} />
      <button type="submit" className="btn btn-sm btn-primary">{at ? 'Save' : 'Save without a time'}</button>
      <button type="button" className="btn btn-sm" onClick={() => setAsking(false)}>Cancel</button>
    </form>
  );
}
