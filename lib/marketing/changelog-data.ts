export type ChangelogEntry = { date: string; title: string; summary: string; items: string[] };

/** Shipped updates, newest first. Only things a customer can notice; must agree with feature-status.ts. */
export const CHANGELOG: ChangelogEntry[] = [
  {
    date: '2026-12-24',
    title: 'A new app',
    summary: 'We rebuilt GrowthDialer around the call day. Some older parts did not come along and are back on the roadmap: call sequences and the first HubSpot connection.',
    items: [
      'Home shows who to call next and who is waiting for you',
      'One history for each lead: calls, notes, messages and status',
      'AI Receptionist for missed calls, on Growth and Pro',
      'Number health, with a daily limit of 100 calls for each number you own',
      'Calling hours and Do Not Call checked before every call',
      'Reports for each person, and the hours when your leads answer',
      'A free trial with 50 minutes of calls and no credit card',
    ],
  },
  {
    date: '2026-05-28',
    title: 'All your calls in one place',
    summary: 'The full call history, with filters.',
    items: ['Filter by incoming and outgoing', 'See daily pickups', 'Incoming calls have their own history'],
  },
  {
    date: '2026-05-20',
    title: 'Parallel dialer',
    summary: 'Call several people at once and talk to the one who answers.',
    items: ['Voicemail detection on each line', 'See every line while it rings'],
  },
  {
    date: '2026-04-18',
    title: 'Power dialer',
    summary: 'The next person rings by itself.',
    items: ['Pause, skip and see who is left', 'Eight call results, with dates for callbacks'],
  },
  {
    date: '2026-04-01',
    title: 'Teams',
    summary: 'More than one person in an account.',
    items: ['Invite people by email', 'Roles for owners, managers and reps'],
  },
];
