/**
 * What the recorded talks say, counted from their transcripts: who does the talking, how many questions you ask,
 * and what people answer most. Only counting words, so it says nothing it cannot show. Pure, so it is tested.
 */
export interface Talk { id: string; who: string; text: string; seconds: number; good: boolean; at: string }
export interface TalkStats {
  calls: number;
  /** Your share of all the words, in percent, and the same for talks that went well. */
  share: number | null; goodShare: number | null;
  /** Questions you ask in a talk, on average. */
  questions: number | null;
  /** The longest stretch you spoke without a pause, in words, on average. */
  stretch: number | null;
  said: Array<{ key: string; label: string; calls: number; example: { id: string; quote: string } }>;
}
/** Fewer talks than this are too few for an average. */
export const ENOUGH_TALKS = 3;

/** What people say to a cold call. A line counts once per call. */
const PHRASES: Array<{ key: string; label: string; test: RegExp }> = [
  { key: 'interest', label: 'Not interested', test: /\b(?:not|n['’]t|no longer) (?:really )?interested\b|\bno,? thank(?:s| you)\b|\bwe['’]?re (?:all set|good)\b|\bi['’]?m (?:all set|good)\b/i },
  { key: 'busy', label: 'No time now', test: /\b(?:i['’]?m|we['’]?re) (?:kind of |a bit |really |very )?(?:busy|driving|in a meeting|in the middle of)\b|\bbad time\b|\bnot a good time\b|\bdon['’]t have (?:the )?time\b/i },
  { key: 'later', label: 'Call me later', test: /\bcall (?:me |us )?(?:back|again|later|tomorrow|next)\b|\btry (?:me |us )?(?:again|later|tomorrow|next)\b/i },
  { key: 'email', label: 'Send me an email', test: /\bsend (?:me|us|it|that|over|an?)\b.{0,24}\b(?:e-?mail|info|information|details)\b|\be-?mail (?:me|us|it)\b/i },
  { key: 'have', label: 'We already have someone', test: /\b(?:already|currently) (?:have|has|got|use|using|work(?:ing)? with)\b|\bhappy with (?:our|who|what)\b/i },
  { key: 'price', label: 'Asked about the price', test: /\bhow much\b|\bwhat(?:['’]s| is| are| does)\b.{0,20}\b(?:price|cost|pricing|rate|rates)\b|\btoo expensive\b|\b(?:no|don['’]t have (?:a|the)) budget\b/i },
  { key: 'who', label: 'Who is this?', test: /\bwho(?:['’]s| is| am i)\b.{0,12}\b(?:this|calling|speaking)\b|\bhow did you get (?:my|this|our) number\b/i },
  { key: 'person', label: 'Not the right person', test: /\bwrong (?:person|number)\b|\bnot the (?:right )?(?:person|one)\b|\b(?:no longer|doesn['’]t|does not) works? here\b|\b(?:talk|speak) to (?:my|our|the) (?:boss|manager|owner|partner)\b/i },
  { key: 'stop', label: 'Do not call again', test: /\b(?:stop|don['’]t|do not|quit) call(?:ing)?\b|\btake (?:me|us) off\b|\bremove (?:me|us|my number)\b/i },
];

const words = (text: string) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
/** The words of a talk by who said them. Lines without a name, notices and the receptionist are left out. */
export function linesOf(text: string): Array<{ you: boolean; text: string }> {
  return text.split(/\n+/).flatMap((line) => {
    const m = /^([^:]{1,30}):\s*(.+)$/.exec(line.trim());
    return !m || /^(notice|receptionist|speaker \d|caller)$/i.test(m[1]) ? [] : [{ you: /^you$/i.test(m[1]), text: m[2] }];
  });
}
const quote = (text: string) => { const t = text.trim(); return t.length <= 90 ? t : `${t.slice(0, 88).replace(/\s+\S*$/, '')}…`; };

export function talkStats(talks: Talk[]): TalkStats {
  let mine = 0, all = 0, goodMine = 0, goodAll = 0, questions = 0, stretch = 0, calls = 0, good = 0;
  const said = new Map<string, TalkStats['said'][number]>();
  for (const t of talks) {
    const lines = linesOf(t.text);
    // Both sides must have spoken, otherwise there was no talk to count.
    if (!lines.some((l) => l.you) || !lines.some((l) => !l.you)) continue;
    calls += 1;
    let you = 0, total = 0, run = 0, longest = 0;
    for (const l of lines) {
      const n = words(l.text);
      total += n;
      if (l.you) { you += n; run += n; longest = Math.max(longest, run); questions += (l.text.match(/\?/g) ?? []).length; } else run = 0;
    }
    mine += you; all += total; stretch += longest;
    if (t.good) { good += 1; goodMine += you; goodAll += total; }
    for (const p of PHRASES) {
      const line = lines.find((l) => !l.you && p.test.test(l.text));
      if (!line) continue;
      const row = said.get(p.key) ?? { key: p.key, label: p.label, calls: 0, example: { id: t.id, quote: quote(line.text) } };
      row.calls += 1;
      said.set(p.key, row);
    }
  }
  const enough = calls >= ENOUGH_TALKS;
  return {
    calls, share: enough && all ? Math.round((mine / all) * 100) : null, goodShare: good >= ENOUGH_TALKS && goodAll ? Math.round((goodMine / goodAll) * 100) : null,
    questions: enough ? Math.round((questions / calls) * 10) / 10 : null, stretch: enough ? Math.round(stretch / calls) : null,
    said: [...said.values()].sort((a, b) => b.calls - a.calls),
  };
}
