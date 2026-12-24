import { LIMITS } from '@/lib/v2/plan';
import { TRIAL_MINUTES } from '@/lib/v2/trial';
import { TRIAL_DAYS } from './plan-pricing';

export type DocSection = {
  id: string;
  title: string;
  answers: { q: string; a: string }[];
  more?: { label: string; href: string }[];
};

/** Help on the website. Say only what the app does today. */
export const DOC_SECTIONS: DocSection[] = [
  {
    id: 'getting-started',
    title: 'Getting started',
    answers: [
      { q: 'Make an account', a: `Sign up with Google or your email. The trial gives you ${TRIAL_DAYS} days and ${TRIAL_MINUTES} minutes of calls to the US and Canada, from a GrowthDialer number.` },
      { q: 'Let the browser use your microphone', a: 'The browser asks the first time you call. Choose Allow. If you said no by mistake, open the site settings beside the address bar and change it.' },
      { q: 'Use a headset', a: 'A wired or USB headset sounds best. Laptop speakers make an echo that the other person hears.' },
    ],
  },
  {
    id: 'dialer',
    title: 'Calling',
    answers: [
      { q: 'Power dialer', a: 'Choose a list and press start. People ring one after another. Say how each call went and the next one begins.' },
      { q: 'Parallel dialer', a: `On Pro, up to ${LIMITS.pro.lines} people ring at once. The first person to pick up is put through to you and the other lines end.` },
      { q: 'Voicemail drop', a: 'Record your message once. When a call reaches a voicemail, one key leaves it and you carry on.' },
      { q: 'Calling hours', a: 'The dialer works out the local time from the area code and stops calls outside 8 AM to 9 PM there. If it does not know the area code, it does not stop the call, so check the time yourself.' },
    ],
    more: [{ label: 'Try the dialer in the demo', href: '/demo' }],
  },
  {
    id: 'leads',
    title: 'Leads and lists',
    answers: [
      { q: 'Import a list', a: 'Upload a CSV. Columns are matched to name, company and phone for you, and you can change a match before you import.' },
      { q: 'Numbers that cannot be dialed', a: 'They are set aside during the import, so they never waste a turn in the dialer.' },
      { q: 'Do Not Call', a: 'Mark a lead as Do Not Call and it leaves every list.' },
      { q: 'Take your data out', a: 'Export leads and calls as CSV at any time.' },
    ],
  },
  {
    id: 'recordings',
    title: 'Recordings and notes',
    answers: [
      { q: 'Turn recording on', a: 'It is in Settings, on every paid plan. You choose if the other person hears a notice. Many places require one, so check the rules where you call.' },
      { q: 'Transcript and summary', a: 'On Growth and Pro, recorded calls over 30 seconds are written up after you hang up. You find them on the call and on the lead.' },
    ],
    more: [{ label: 'What the AI does and does not do', href: '/features/ai' }],
  },
  {
    id: 'incoming',
    title: 'Calls that come back',
    answers: [
      { q: 'Where they ring', a: 'In your browser first, then on your own phone if you add one in Settings.' },
      { q: 'When you miss one', a: `The caller reaches your voicemail, or the AI Receptionist on Growth (${LIMITS.growth.receptionistMinutes} minutes a month) and Pro (${LIMITS.pro.receptionistMinutes} minutes a month). The message waits in your Inbox.` },
    ],
  },
  {
    id: 'team',
    title: 'Your team',
    answers: [
      { q: 'Invite people', a: 'Send an invite by email and choose owner, manager or rep.' },
      { q: 'Give each person a number', a: 'Numbers belong to people, so a callback rings the rep who called.' },
      { q: 'See how it is going', a: 'Reports show calls, pickups and talk time for each person.' },
    ],
  },
  {
    id: 'integrations',
    title: 'Other tools',
    answers: [
      { q: 'CRM', a: 'CSV in and out works with every CRM today. Direct connections are being built, HubSpot first.' },
      { q: 'API', a: 'A public API is planned and not available yet.' },
    ],
    more: [{ label: 'See what is being built', href: '/integrations' }, { label: 'What the API will do', href: '/docs/api' }],
  },
];
