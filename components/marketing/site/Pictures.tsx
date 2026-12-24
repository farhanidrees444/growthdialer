'use client';

import { ArrowRight } from 'lucide-react';
import { useCycle } from '@/components/marketing/v2/motion';

/** More small pictures of the app with sample data. The home page's own are in home/Visuals.tsx. */

const RESULTS = ['Interested', 'Meeting booked', 'Call back', 'Not interested', 'No answer', 'Voicemail', 'Wrong number', 'Do not call'];
const ORDER = [4, 0, 5, 2, 4, 1];

export function ResultKeys() {
  const { step, ref } = useCycle(ORDER.length, 1500);
  return (
    <div ref={ref} className="gd-app" role="img" aria-label="Eight results a call can have. One press saves it and the next person rings.">
      <div className="gd-app-bar"><b>How did it go?</b><span>Saved to the lead</span></div>
      <div className="gd-keys">{RESULTS.map((r, i) => <span key={r} data-on={ORDER[step] === i || undefined}>{r}</span>)}</div>
    </div>
  );
}

const COLUMNS = [['full_name', 'Name'], ['org', 'Company'], ['mobile no.', 'Phone'], ['town', 'City']];

export function CsvMatch() {
  return (
    <div className="gd-app" role="img" aria-label="Columns from a CSV file matched to the fields of a lead.">
      <div className="gd-app-bar"><b>dentists-december.csv</b><span>Your columns, our fields</span></div>
      <div className="gd-csv">{COLUMNS.map(([from, to]) => <p key={from}><span>{from}</span><ArrowRight size={16} /><b>{to}</b></p>)}</div>
    </div>
  );
}

const REPS = [
  { name: 'Priya', calls: 142, talks: 19 },
  { name: 'Marcus', calls: 118, talks: 21 },
  { name: 'Elena', calls: 96, talks: 9 },
];

export function RepReport() {
  return (
    <div className="gd-app" role="img" aria-label="A report with calls and conversations for three people.">
      <div className="gd-app-bar"><b>This week</b><span>Conversations</span></div>
      <div className="gd-reps">
        {REPS.map((r) => <div key={r.name}><b>{r.name}</b><small>{r.talks} of {r.calls} calls</small><i><em style={{ width: `${(r.talks / 21) * 100}%` }} /></i></div>)}
      </div>
    </div>
  );
}
