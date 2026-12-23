/**
 * Who may text whom. Each country has its own rules; this is the one place that knows them.
 * Countries are added here one at a time, after their rules are checked.
 */
import { phoneInfo } from './phone-info.ts';

export type TextingRule =
  | { allowed: true }
  /** Carriers in this country deliver texts only from a registered business. */
  | { allowed: false; why: 'needs_registration' }
  | { allowed: false; why: 'not_available' | 'bad_number' };

export const MAX_TEXT_LENGTH = 1000;
const STOP_WORDS = new Set(['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT']);
const START_WORDS = new Set(['START', 'UNSTOP', 'YES']);

/** `registered`: the user's business texting registration is approved. */
export function textingRule(ourNumber: string, theirNumber: string, registered: boolean): TextingRule {
  const from = phoneInfo(ourNumber).country;
  const to = phoneInfo(theirNumber).country;
  if (!from || !to) return { allowed: false, why: 'bad_number' };
  // Any text that touches a US number needs the US carrier registration.
  if (from === 'US' || to === 'US') return registered ? { allowed: true } : { allowed: false, why: 'needs_registration' };
  // Canada: local numbers may text Canadian numbers without a registration.
  if (from === 'CA' && to === 'CA') return { allowed: true };
  return { allowed: false, why: 'not_available' };
}

export function ruleMessage(rule: TextingRule): string {
  if (rule.allowed) return '';
  if (rule.why === 'needs_registration') return 'Texting to or from US numbers opens once your business is registered with the carriers. Finish it in Settings, Texting.';
  if (rule.why === 'bad_number') return 'That phone number does not look right. Check it and try again.';
  return 'Texting is not available between these two countries yet.';
}

export function stopWord(body: string): 'stop' | 'start' | null {
  const word = body.trim().toUpperCase().replace(/[.!]+$/, '');
  return STOP_WORDS.has(word) ? 'stop' : START_WORDS.has(word) ? 'start' : null;
}

/** The first text to someone tells them how to stop. */
export function withStopLine(body: string, firstToThem: boolean): string {
  const text = body.replace(/\r\n/g, '\n').trim();
  return firstToThem && !/\bstop\b/i.test(text) ? `${text}\nReply STOP to opt out.` : text;
}

export interface TextRow {
  id: string; direction: 'incoming' | 'outgoing'; our_number: string; their_number: string;
  body: string; status: string; fail_reason: string | null; read_at: string | null; created_at: string;
}
export interface TextThread { number: string; last: TextRow; unread: number; count: number }

/** `rows` newest first: one thread per person. */
export function textThreads(rows: TextRow[]): TextThread[] {
  const map = new Map<string, TextThread>();
  for (const r of rows) {
    const t = map.get(r.their_number);
    const unread = r.direction === 'incoming' && !r.read_at ? 1 : 0;
    if (t) { t.unread += unread; t.count += 1; } else map.set(r.their_number, { number: r.their_number, last: r, unread, count: 1 });
  }
  return [...map.values()];
}
