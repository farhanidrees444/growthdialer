/** What people say when they push back, and an answer to start from. Users write their own over it. */
export type ObjectionKey = 'not_interested' | 'busy' | 'have_one' | 'send_email' | 'price' | 'later' | 'not_me' | 'who';
export interface Objection { key: ObjectionKey; label: string; answer: string; heard: RegExp }

export const OBJECTIONS: Objection[] = [
  { key: 'not_interested', label: 'Not interested', answer: 'That is fair {name}, you were not expecting my call. Can I ask one thing: how are you handling this today?',
    heard: /\b(?:not|isn't|aren't|wouldn't be|no longer) (?:really |very |at all |all that |that )?interested\b|\bno interest\b|\bno,? thank(?:s| you)\b/ },
  { key: 'busy', label: 'I am busy', answer: 'Of course. I can call at a better time. Is later today or tomorrow morning easier for you?',
    heard: /\b(?:i'm|i am|we're|we are|really|too|pretty|kind of|very|super|a bit|little) (?:\w+ )?busy\b|\b(?:bad|not a good|not a great|isn't a good|isn't a great) time\b|\bin (?:a|the middle of a|another) meeting\b|\b(?:don't|do not) have (?:the |any )?time\b|\bcan't talk\b/ },
  { key: 'have_one', label: 'We already have one', answer: 'Good to hear, many people I talk to do. What do you like about it, and what would you change if you could?',
    heard: /\balready (?:have|use|using|got|working with|work with|covered)\b|\b(?:happy|fine|good) with (?:what|who|our|the)\b|\b(?:we're|we are|i'm|i am) all set\b|\bunder contract\b|\bhave (?:someone|somebody|a vendor|a provider|a company) (?:for|that|who|doing)\b/ },
  { key: 'send_email', label: 'Send me an email', answer: 'Happy to. So I send only what helps you: what matters most here? And can we set ten minutes for after you have read it?',
    heard: /\b(?:send|shoot|drop) (?:me|us|it|that|over|something|some|an)\b.*\b(?:e-?mail|info|information|details|brochure)\b|\b(?:just|can you|could you|please) e-?mail (?:me|us|it)\b|\bin an e-?mail\b/ },
  { key: 'price', label: 'Too expensive', answer: 'I hear you. If the price were not in the way, would this be worth a look?',
    heard: /\b(?:too|so|very|really|pretty) expensive\b|\b(?:no|don't have a|don't have the|don't have any|not in the|not in our) (?:money|budget)\b|\bcan't afford\b|\bcosts? too much\b|\btoo much money\b/ },
  { key: 'later', label: 'Call me later', answer: 'Sure. What will be different by then? Let us pick a day now, so I do not have to chase you.',
    heard: /\bcall (?:me |us )?(?:back )?(?:later|next (?:week|month|quarter|year)|in a (?:few|couple)|after the)\b|\bcall (?:me|us) back\b|\b(?:maybe|try|again|back|until) (?:me |us )?(?:next|after the) (?:week|month|quarter|year|holidays)\b/ },
  { key: 'not_me', label: 'Not the right person', answer: 'Thank you for telling me. Who looks after this, and may I say that you sent me to them?',
    heard: /\b(?:not|isn't|wrong) (?:the )?(?:right |best )?person\b|\b(?:don't|do not) handle (?:that|this|it|those)\b|\bnot (?:in charge of|responsible for)\b|\bnot my (?:department|decision)\b/ },
  { key: 'who', label: 'Who is this?', answer: 'Fair question. I am ____ from ____, and this is a sales call. I called you because ____. If it is not for you, tell me and I will not call again.',
    heard: /\b(?:how|where) did you (?:get|find) (?:my|this|our)\b|\bwho (?:is this|are you|is calling|am i speaking)\b|\bis this a (?:sales|cold) call\b|\bare you (?:selling|trying to sell)\b/ },
];
export const MAX_ANSWER = 600;

/** Which push back a sentence holds. When it holds several, the one said last counts. */
export function objectionIn(text: string): ObjectionKey | null {
  const said = text.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ');
  let found: ObjectionKey | null = null, at = -1;
  for (const o of OBJECTIONS) {
    for (const m of said.matchAll(new RegExp(o.heard.source, 'g'))) if (m.index > at) { at = m.index; found = o.key; }
  }
  return found;
}

/** The last push back of the other person, until they have said two more things after it. `id` stays the same while they finish the sentence. */
export function lastObjection(words: Array<{ who: 'you' | 'them' | null; text: string }>): { key: ObjectionKey; id: string } | null {
  let later = 0;
  for (let i = words.length - 1; i >= 0 && later < 3; i -= 1) {
    if (words[i].who !== 'them') continue;
    later += 1;
    const key = objectionIn(words[i].text);
    if (key) return { key, id: `${i}:${key}` };
  }
  return null;
}
