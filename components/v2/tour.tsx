'use client';

import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Pic, type PicName } from '@/components/v2/pic';
import type { PlaceId } from '@/lib/nav';

interface Stop { place: PlaceId; pic: PicName; title: string; text: string }
/** The five places a new person needs, in the order of a first day. Places the account cannot see are left out. */
const STOPS: Stop[] = [
  { place: 'numbers', pic: 'phone', title: 'Start with a number', text: 'People see it when you call. On the trial you connect the phone you have. A plan adds business numbers, and calls back to those ring here.' },
  { place: 'people', pic: 'upload', title: 'Bring your leads', text: 'Import a CSV or add people one by one. Each person keeps their calls, notes and texts in one history.' },
  { place: 'dialer', pic: 'queue', title: 'Call from the Dialer', text: 'Pick a list and press Start. When you save a result, the next call begins by itself. Calling hours and do-not-call are checked for you.' },
  { place: 'inbox', pic: 'inbox', title: 'Call back from the Inbox', text: 'Missed calls and voicemails wait here until you call back or mark them done.' },
  { place: 'calls', pic: 'list', title: 'Every call is kept', text: 'Calls and Reports show what happened: who picked up, the recording, and how the week is going.' },
];
export const TOUR_SEEN = 'gd_v2_tour';

/** A short walk through the menu for someone new. It points at the real menu, one place at a time. */
export function Tour({ open, onClose, places, onStop }: { open: boolean; onClose: () => void; places: readonly PlaceId[]; onStop: (place: PlaceId | null) => void }) {
  const stops = STOPS.filter((s) => places.includes(s.place));
  const [at, setAt] = useState(0);
  const [top, setTop] = useState<number | null>(null);
  const [arrow, setArrow] = useState(40);
  const stop = open ? stops[Math.min(at, stops.length - 1)] : undefined;
  const last = at >= stops.length - 1;

  const close = useCallback(() => {
    try { localStorage.setItem(TOUR_SEEN, 'seen'); } catch { /* shown again next time */ }
    setAt(0); onStop(null); onClose();
  }, [onClose, onStop]);

  useEffect(() => { onStop(stop?.place ?? null); }, [stop?.place, onStop]);

  // Stand beside the place in the menu that this step is about.
  useLayoutEffect(() => {
    if (!stop) return undefined;
    const place = () => {
      const link = document.querySelector<HTMLElement>(`.v2 .side [data-tour-place="${stop.place}"]`);
      const box = link?.getBoundingClientRect();
      const y = box ? Math.max(16, Math.min(box.top - 28, window.innerHeight - 350)) : 120;
      setTop(y);
      setArrow(box ? Math.min(310, Math.max(20, box.top + box.height / 2 - y - 6)) : 40);
    };
    const first = window.setTimeout(place, 260);
    window.addEventListener('resize', place);
    return () => { window.clearTimeout(first); window.removeEventListener('resize', place); };
  }, [stop]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); if (last) close(); else setAt((n) => n + 1); }
      else if (e.key === 'ArrowLeft') setAt((n) => Math.max(0, n - 1));
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, last, close]);

  if (!stop) return null;
  return (
    <div className="tour" data-v2-modal>
      <div className="tour-shade" onClick={close} aria-hidden="true" />
      <section role="dialog" aria-modal="true" aria-label="A short tour" className="tour-card" style={{ top: top ?? 120, visibility: top === null ? 'hidden' : undefined, ['--arrow' as string]: `${arrow}px` }} key={stop.place}>
        <button type="button" className="btn btn-icon btn-ghost tour-x" aria-label="Close the tour" onClick={close}><X size={17} aria-hidden="true" /></button>
        <div className="tour-pic"><Pic name={stop.pic} width={150} /></div>
        <p className="tour-n num" aria-live="polite">{at + 1} of {stops.length}</p>
        <h2>{stop.title}</h2>
        <p>{stop.text}</p>
        <div className="tour-row">
          {at > 0 ? <button type="button" className="btn btn-40" onClick={() => setAt((n) => n - 1)}>Back</button> : <button type="button" className="btn btn-40 btn-ghost" onClick={close}>Skip</button>}
          <button type="button" className="btn btn-40 btn-primary" autoFocus onClick={() => (last ? close() : setAt((n) => n + 1))}>{last ? 'Done' : 'Next'}</button>
        </div>
      </section>
    </div>
  );
}
