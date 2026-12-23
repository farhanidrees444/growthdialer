/** The summary as sentences. It is saved as a list, a list written as text, or plain text. */
export function summaryText(value: unknown): string | null {
  let v = value;
  if (typeof v === 'string' && v.trim().startsWith('[')) {
    try { v = JSON.parse(v); } catch { /* plain text that starts with a bracket */ }
  }
  const text = Array.isArray(v) ? v.filter((x) => typeof x === 'string').join(' ') : typeof v === 'string' ? v : '';
  return text.trim() || null;
}

/**
 * Names instead of "Speaker 1" and "Speaker 2". The first side of a recording is the leg we recorded:
 * our user on a call made in the browser, the other person on an incoming call.
 */
export function nameSpeakers(transcript: string | null, firstSide: 'you' | 'them' | null, them: string): string | null {
  if (!transcript || !firstSide) return transcript;
  const other = them.trim().split(/\s+/)[0] || 'Them';
  const who = /^[+\d(]/.test(other) || them === 'Hidden number' ? 'Them' : other;
  const names = firstSide === 'you' ? ['You', who] : [who, 'You'];
  return transcript.replace(/^Speaker ([12]):/gm, (_, n: string) => `${names[Number(n) - 1]}:`);
}
