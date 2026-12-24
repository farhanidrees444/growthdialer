/** Points saved without a full stop would run into each other. */
const sentence = (text: string) => (/[.!?…:;]['")\]]?$/.test(text) ? text : `${text}.`);

/** The summary as sentences. It is saved as a list, a list written as text, or plain text. */
export function summaryText(value: unknown): string | null {
  let v = value;
  if (typeof v === 'string' && v.trim().startsWith('[')) {
    try { v = JSON.parse(v); } catch { /* plain text that starts with a bracket */ }
  }
  const text = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => sentence(x.trim())).join(' ') : typeof v === 'string' ? v : '';
  return text.trim() || null;
}

const NOTICE = /this call may be recorded for quality purposes[.!]?/i;

/** The recording notice is played by the app, so it gets its own line and is not put in anyone's mouth. */
function markNotice(transcript: string): string {
  return transcript.split('\n').flatMap((line) => {
    const found = line.match(NOTICE);
    if (!found) return [line];
    const speaker = line.match(/^Speaker [12]:\s*/)?.[0] ?? '';
    const start = found.index ?? 0;
    const before = line.slice(speaker.length, start).trim();
    const after = line.slice(start + found[0].length).trim();
    return [before && `${speaker}${before}`, `Notice: ${found[0]}`, after && `${speaker}${after}`].filter(Boolean) as string[];
  }).join('\n');
}

/**
 * Names instead of "Speaker 1" and "Speaker 2". The first side of a recording is the leg we recorded:
 * our user on a call made in the browser, the other person on an incoming call.
 */
export function nameSpeakers(input: string | null, firstSide: 'you' | 'them' | null, them: string): string | null {
  const transcript = input && markNotice(input);
  if (!transcript || !firstSide) return transcript;
  const other = them.trim().split(/\s+/)[0] || 'Them';
  const who = /^[+\d(]/.test(other) || them === 'Hidden number' ? 'Them' : other;
  const names = firstSide === 'you' ? ['You', who] : [who, 'You'];
  return transcript.replace(/^Speaker ([12]):/gm, (_, n: string) => `${names[Number(n) - 1]}:`);
}
