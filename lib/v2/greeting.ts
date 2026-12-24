/**
 * Is it a person who picked up, their voicemail, or a phone that screens its calls?
 * Read from the words the other side says. Strict on purpose: calling a person a machine is the worse mistake.
 * Pure, so it is tested.
 */
export type Machine = 'voicemail' | 'screening';

const SCREENING = [
  /\b(record|say|state) your name,? [^.?!]{0,24}\b(reason|why)\b/i,
  /\bsee if (this|the) person is available\b/i,
  /\b(call assist|call screen(ing)?) (by|from) google\b|\bscreening service from google\b/i,
];
const VOICEMAIL = [
  /\b(leave|record) (me |us |him |her |them )?(a |an |your )?((brief|short|quick|detailed|clear) )*(message|voice ?mail|voice message|name and (phone )?number|name, )/i,
  /\b(at|after|hear) the (tone|beep)\b/i,
  /\b(can(['’]?t|not)|unable to|not able to) (get to|come to|make it to|take|answer) (the |my |your )?(phone|call)\b/i,
  /\b(no ?one|nobody) (is )?available to (take|answer) your call\b/i,
  /\bnot available to (take|answer) your call\b/i,
  /\b(person|party|number|customer) you (are|were|['’]?re) (trying to reach|calling|dialing) (is|are) (not available|unavailable)\b/i,
  /\b(forwarded|transferred) to (an? )?(automat(ed|ic) )?voice/i,
  /\b(voice ?mail|mailbox) (box )?(is full|of |belonging to|that has not been set up|has not been set up)/i,
  /\breached (the )?(voice ?mail|mailbox)\b/i,
];
/** A person at the desk also says "message": those are questions, and offers to take one. */
const PERSON = /\b(would|do|did|could|can) you (like|want|wish|care|please)?\s*(to )?leave\b|\btake a message\b/i;
/** What machines go on to say after the greeting. */
const MACHINE_TALK = /\bpress (\d|one|two|three|four|five|star|pound|hash)\b|\bhang up\b|\bmore options\b|\brecording\b|\bmain menu\b/i;

const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** What one stretch of words gives away, or null when it could be a person. */
export function machineIn(text: string): Machine | null {
  if (SCREENING.some((r) => r.test(text))) return 'screening';
  if (PERSON.test(text)) return null;
  // Questions are asked by people.
  const said = text.split(/(?<=[.!?])\s+/).filter((s) => !s.trim().endsWith('?')).join(' ');
  return VOICEMAIL.some((r) => r.test(said)) ? 'voicemail' : null;
}

/** Words before the greeting and after it that only a person would say. More than this and someone is talking. */
const PERSON_WORDS = 14;
/** A greeting comes at the start of a call. */
const START_MS = 60_000;

/** Who is on the line in a live call, from the words so far. A person who comes on later takes it back. */
export function machineHeard(words: Array<{ who: 'you' | 'them' | null; text: string; at: number }>): Machine | null {
  const theirs = words.filter((w) => w.who !== 'you');
  const start = words[0]?.at ?? 0;
  let found: Machine | null = null, since = 0, before = 0;
  for (const w of theirs) {
    const now = w.at - start <= START_MS ? machineIn(w.text) : null;
    if (now) {
      if (found || before <= PERSON_WORDS) { found = now; since = 0; }
    } else if (!found) before += wordsIn(w.text);
    else if (!MACHINE_TALK.test(w.text)) since += wordsIn(w.text);
  }
  // Someone who answers after screening says a word or two; a greeting has more to say.
  return found === 'screening' ? (since > 0 ? null : found) : since > PERSON_WORDS ? null : found;
}

/** The same for a saved transcript, whose lines start with the speaker's name. */
export function voicemailTalk(transcript: string | null | undefined): boolean {
  if (!transcript) return false;
  const lines = transcript.split('\n').map((line) => {
    const m = /^([^:]{1,60}):\s*(.*)$/.exec(line.trim());
    return m ? { who: m[1], text: m[2] } : { who: '', text: line.trim() };
  }).filter((l) => l.text && l.who !== 'Notice');
  const at = lines.findIndex((l) => l.who !== 'You' && machineIn(l.text) === 'voicemail');
  if (at < 0) return false;
  const same = (l: { who: string }) => l.who === lines[at].who;
  const count = (list: typeof lines) => list.filter((l) => same(l) && !machineIn(l.text) && !MACHINE_TALK.test(l.text)).reduce((s, l) => s + wordsIn(l.text), 0);
  // A long greeting may be split over a few lines before it says "leave a message".
  return count(lines.slice(0, at)) <= 45 && count(lines.slice(at + 1)) <= PERSON_WORDS;
}
