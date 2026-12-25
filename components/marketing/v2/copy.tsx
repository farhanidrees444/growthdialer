/**
 * Copy shared by the home page and the footer.
 * HARD RULE: no invented traction, revenue, user counts, names, or logos.
 */
import { LIMITS } from '@/lib/v2/plan';
import { TRIAL_DAYS } from '@/lib/marketing/plan-pricing';

/** What buyers worry about before they sign up, in the order they ask it. */
export const FAQS = [
  {
    q: 'What do I get for free?',
    a: `${TRIAL_DAYS} days and 50 minutes of calls to the US and Canada with the power dialer, from a GrowthDialer number. No credit card. Your own number, recording, transcripts, parallel dialing and the AI Receptionist are part of the paid plans: recording on all of them, transcripts and the Receptionist from Growth, parallel dialing on Pro. When the trial ends, nothing is charged unless you choose a plan.`,
  },
  {
    q: 'Will people hear silence when they pick up?',
    a: 'With the power dialer you call one person at a time and hear the ringing yourself. When several phones ring at once, there is a short wait while the first person who answers is connected to you. Every dialer of this kind has it, and we are working on making ours shorter. For your most important accounts, call one at a time.',
  },
  {
    q: 'Will my number be marked as spam?',
    a: 'No dialer can promise it won’t. Calling too much from one number is a common cause, so each number stops at 100 calls a day, and you can see when people answer it less.',
  },
  {
    q: 'Does it work with my CRM?',
    a: 'Through files, for now. You bring your list in as a CSV and take leads and calls out the same way, which every CRM can read. A direct HubSpot connection is being built first, then Salesforce, Zapier and Slack.',
  },
  {
    q: 'Can I trust the notes?',
    a: 'Trust them, and check names and numbers. The recording and the full transcript sit next to each summary, so you can hear what was really said. Transcripts and summaries are for recorded calls on Growth and Pro.',
  },
  {
    q: 'Does the AI Receptionist pretend to be a person?',
    a: `No. It says that it is an automated assistant, takes a message and puts it in your Inbox. It does not book meetings or pass calls on. Growth has ${LIMITS.growth.receptionistMinutes} minutes a month and Pro has ${LIMITS.pro.receptionistMinutes}. After that, missed calls go to voicemail until the next month.`,
  },
  {
    q: 'Is it legal to call my list?',
    a: 'That depends on who you call and where, and it stays your responsibility. GrowthDialer helps: before a call it checks your Do Not Call marks and, when the area code tells it where the person is, the local time. It also saves the outcome of each call. It does not check the national do-not-call registry for you.',
  },
  {
    q: 'What do I need to start?',
    a: 'A computer, a headset and a list. Calls run in your browser. You can’t bring a number you already own yet, so you buy a local one inside the app when you choose a plan.',
  },
] as const;

export const FOOTER_TAGLINE =
  'A sales dialer for people who call every day. It dials, writes up the call and reminds you who is next.';
