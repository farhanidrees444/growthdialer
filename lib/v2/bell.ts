/**
 * What the bell holds. Notifications are things that happened; To-Do is what is still yours to do.
 * One person is never in To-Do twice. Pure, so it is tested.
 */
export type EventKind = 'missed' | 'voicemail' | 'message' | 'text' | 'joined' | 'leads';
export interface BellEvent { key: string; kind: EventKind; who: string; note: string | null; at: string; id: string; number: string | null }

export type TaskKind = 'setup' | 'callback' | 'caller' | 'text' | 'result';
export interface Task { key: string; kind: TaskKind; who: string; note: string | null; at: string | null; id: string; number: string | null; late?: boolean; href?: string; via?: 'message' | 'voicemail' | 'missed'; seconds?: number }

export interface BellInput {
  setup: Array<{ key: string; title: string; text: string; href: string; done: boolean }>;
  callbacks: Array<{ id: string; name: string; number: string | null; due: string }>;
  callers: Array<{ id: string; contact: string; via: 'message' | 'voicemail' | 'missed'; note: string | null; number: string | null; at: string }>;
  texts: Array<{ number: string; name: string | null; body: string; at: string }>;
  results: Array<{ id: string; contact: string; number: string | null; seconds: number; at: string }>;
}

/** In the order to do them: getting ready, promises that are due, people who wait, texts to answer, then results to fill in. */
export function tasksFrom(i: BellInput, now: Date): Task[] {
  const out: Task[] = i.setup.filter((s) => !s.done).map((s) => ({ key: `s${s.key}`, kind: 'setup', who: s.title, note: s.text, at: null, id: s.key, number: null, href: s.href }));
  const seen = new Set<string>();
  const add = (t: Task) => {
    if (t.number && seen.has(t.number)) return;
    if (t.number) seen.add(t.number);
    out.push(t);
  };
  for (const c of i.callbacks) add({ key: `l${c.id}`, kind: 'callback', who: c.name, note: null, at: c.due, id: c.id, number: c.number, late: new Date(c.due) < now });
  for (const c of i.callers) add({ key: `c${c.id}`, kind: 'caller', who: c.contact, note: c.note, at: c.at, id: c.id, number: c.number, via: c.via });
  for (const t of i.texts) add({ key: `t${t.number}`, kind: 'text', who: t.name ?? t.number, note: t.body, at: t.at, id: t.number, number: t.number });
  for (const r of i.results) add({ key: `r${r.id}`, kind: 'result', who: r.contact, note: null, at: r.at, id: r.id, number: r.number, seconds: r.seconds });
  return out;
}

export const newestFirst = (events: BellEvent[]): BellEvent[] => [...events].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
/** How many arrived since the bell was last opened. */
export const countNew = (events: BellEvent[], seenAt: number): number => events.filter((e) => new Date(e.at).getTime() > seenAt).length;
