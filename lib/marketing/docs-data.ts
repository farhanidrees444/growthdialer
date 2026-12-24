export type DocSection = {
  id: string;
  title: string;
  description: string;
  href: string;
  topics: string[];
};

export const DOC_SECTIONS: DocSection[] = [
  {
    id: 'getting-started',
    title: 'Getting started',
    description: 'Create a workspace, invite reps, and make your first call in under ten minutes.',
    href: '/docs#getting-started',
    topics: ['Google sign-in', 'Workspace setup', 'Browser mic permissions', 'First outbound dial'],
  },
  {
    id: 'dialer',
    title: 'AI Dialer',
    description: 'Click-to-call, power dialing, parallel lines on Pro, outcomes, and call controls.',
    href: '/docs#dialer',
    topics: ['Your queue', 'Time between calls', 'Parallel dialing', 'Keypad', 'Voicemail drop'],
  },
  {
    id: 'leads',
    title: 'Leads & import',
    description: 'CSV import, lead fields, hot/callback queues, and DNC handling.',
    href: '/docs#leads',
    topics: ['CSV column mapping', 'Phone normalization', 'Lead detail timeline', 'Bulk actions'],
  },
  {
    id: 'recordings',
    title: 'Recordings & AI',
    description: 'Recordings on every plan, transcripts and summaries on Growth and Pro.',
    href: '/docs#recordings',
    topics: ['Turn recording on', 'Recording notice', 'Read the summary', 'Listen again in Calls'],
  },
  {
    id: 'integrations',
    title: 'Integrations',
    description: 'CSV in and out today, and the waitlist for CRM connectors.',
    href: '/integrations',
    topics: ['CSV import', 'CSV export', 'CRM waitlist'],
  },
  {
    id: 'team',
    title: 'Team & workspace',
    description: 'Roles, invites, and a number for each person.',
    href: '/docs#team',
    topics: ['Owner, manager, rep', 'Invite by email', 'Phone numbers', 'Hand leads over'],
  },
  {
    id: 'api',
    title: 'Public API · Roadmap',
    description: 'A public REST API and webhooks are on the roadmap — not available yet. Use CSV import and export today.',
    href: '/docs/api',
    topics: ['What’s planned', 'CSV import and export', 'Request early access'],
  },
];
