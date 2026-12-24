/** Giving a talk its result afterwards, from Home or from the to-do list. */
import { toast } from 'sonner';

export const RESULTS: Array<{ value: string; label: string }> = [
  { value: 'interested', label: 'Interested' }, { value: 'meeting_booked', label: 'Meeting booked' }, { value: 'callback', label: 'Call back tomorrow' },
  { value: 'gatekeeper', label: 'Gatekeeper' }, { value: 'not_interested', label: 'Not interested' }, { value: 'wrong_number', label: 'Wrong number' }, { value: 'dnc', label: 'Do not call' }, { value: 'skip', label: 'Nothing to save' },
];
const SKIPPED = 'gd_v2_skipped_results';
export const readSkipped = (): string[] => { try { const v: unknown = JSON.parse(localStorage.getItem(SKIPPED) ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } };

/** Saves the result on the call and on the lead. Tells the user when it did not work. */
export async function giveResult(id: string, value: string, meetingAt?: Date | null): Promise<boolean> {
  if (value === 'skip') { try { localStorage.setItem(SKIPPED, JSON.stringify([...readSkipped(), id].slice(-200))); } catch { /* it shows again next time */ } return true; }
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  try {
    const res = await fetch(`/api/calls/${id}/disposition`, {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ disposition: value, ...(value === 'callback' ? { callback_at: tomorrow.toISOString() } : {}), ...(value === 'meeting_booked' && meetingAt ? { meeting_at: meetingAt.toISOString() } : {}) }),
    });
    if (!res.ok) throw new Error(String(res.status));
    return true;
  } catch {
    toast.error('We could not save this result. Try again.');
    return false;
  }
}
