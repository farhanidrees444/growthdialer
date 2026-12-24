/**
 * Everything that happened with one person, newest first: calls, texts, notes,
 * messages the receptionist took and status changes. Pure, so it is tested.
 */
export type TimelineItem =
  | { kind: 'call'; id: string; at: string; direction: 'incoming' | 'outgoing'; result: 'connected' | 'missed' | 'voicemail' | 'no_answer'; outcome: string | null; seconds: number; notes: string | null; summary: string | null; recorded: boolean }
  | { kind: 'message'; id: string; at: string; summary: string | null }
  | { kind: 'text'; id: string; at: string; direction: 'incoming' | 'outgoing'; body: string; failed: boolean }
  | { kind: 'note'; id: string; at: string; body: string }
  | { kind: 'status'; id: string; at: string; to: string }
  | { kind: 'added'; id: string; at: string; list: string | null };

/** Calls nobody answered, one after the other, are one line: "No answer, 4 times". */
export type TimelineRow = TimelineItem | { kind: 'tries'; id: string; at: string; first: string; count: number };

const newest = (a: { at: string }, b: { at: string }) => new Date(b.at).getTime() - new Date(a.at).getTime();
const quiet = (x: TimelineItem) => x.kind === 'call' && x.direction === 'outgoing' && x.result === 'no_answer' && !x.outcome && !x.notes;

export function timelineRows(items: TimelineItem[]): TimelineRow[] {
  const out: TimelineRow[] = [];
  let run: TimelineItem[] = [];
  const close = () => {
    if (run.length === 1) out.push(run[0]);
    else if (run.length > 1) out.push({ kind: 'tries', id: run[0].id, at: run[0].at, first: run[run.length - 1].at, count: run.length });
    run = [];
  };
  for (const x of [...items].sort(newest)) {
    if (quiet(x)) { run.push(x); continue; }
    close();
    out.push(x);
  }
  close();
  return out;
}

/** What happened on a call, as a short sentence. */
export function callWords(c: { direction: string; result: string; seconds: number }, length: (seconds: number) => string): string {
  const talked = c.seconds > 0 ? `, talked ${length(c.seconds)}` : '';
  if (c.direction === 'incoming') return c.result === 'connected' ? `They called${talked}` : c.result === 'voicemail' ? 'They left a voicemail' : 'They called, you missed it';
  return c.result === 'connected' ? `You called${talked}` : c.result === 'voicemail' ? 'You reached their voicemail' : 'You called, no answer';
}

/** A line the app wrote into a lead's notes after a call: "[Dec 24, 6:54 AM · Interested] ...". The time line shows the call itself. */
const LOGGED = /^\[[^\]]{4,80} · [^\]]{1,40}\] /;

/** Splits a lead's notes into what a person wrote or imported, and the lines added after calls. */
export function splitNotes(notes: string | null | undefined): { own: string; logged: string } {
  const own: string[] = [], logged: string[] = [];
  let inLog = false;
  for (const line of (notes ?? '').split('\n')) {
    if (LOGGED.test(line)) inLog = true;
    (inLog ? logged : own).push(line);
  }
  return { own: own.join('\n').trim(), logged: logged.join('\n').trim() };
}
export const joinNotes = (own: string, logged: string): string => [own.trim(), logged.trim()].filter(Boolean).join('\n');
