import type { SolutionPageData } from '@/components/marketing/SolutionPage';
import { PRICING_SUMMARY } from './plan-pricing';

export const SOLUTION_PAGES: Record<string, SolutionPageData> = {
  'sdr-teams': {
    slug: 'sdr-teams',
    eyebrow: 'SDR Teams',
    title: 'More connects.',
    titleAccent: 'Less admin after every dial.',
    description:
      'Built for reps who live in the queue: power-dial through call lists, auto-record every conversation, disposition in one click — and keep full call history on every lead.',
    pains: [
      {
        title: 'Queue friction',
        body: 'Reps lose minutes between calls updating fields. One-click dispositions keep the rhythm unbroken — every outcome logged automatically.',
      },
      {
        title: 'No context at pickup',
        body: 'Earlier calls, notes, and your script are on screen before the prospect answers, with no tab switching.',
      },
      {
        title: 'Coaching without shadowing',
        body: 'Managers see calls, pickups, and talk time per rep, then open the recording. On Growth and Pro they can read the summary instead.',
      },
    ],
    capabilities: [
      'Power dialer that starts the next call by itself, parallel dialing on Pro',
      'One-click outcomes with callback and meeting times',
      'Call recording, with transcripts and AI summaries on Growth and Pro',
      'Local numbers, with a daily cap and a health check from your own calls',
      'CSV import and export today, CRM connectors in development',
    ],
    outcome:
      'SDR managers get connect rates per rep in Reports while reps spend their shift talking — not typing.',
  },
  'ae-teams': {
    slug: 'ae-teams',
    eyebrow: 'AE Teams',
    title: 'Every discovery call',
    titleAccent: 'becomes a searchable record.',
    description:
      'AEs run fewer, higher-stakes calls. GrowthDialer keeps the full conversation: recording, transcript, and summary, all on the lead.',
    pains: [
      {
        title: 'Lost nuance in notes',
        body: 'AEs paraphrase; buyers forget details. On Growth and Pro, full transcripts and short summaries stay on the lead.',
      },
      {
        title: 'Handoff gaps from SDR',
        body: 'Prior SDR calls, dispositions, and recordings roll up to one lead profile — no Slack threads to reconstruct context.',
      },
      {
        title: 'Missed calls from buyers',
        body: 'The AI Receptionist answers when you’re in a meeting, takes a message, and puts it in your Inbox. On paid Growth and Pro plans.',
      },
    ],
    capabilities: [
      'Manual dial + click-to-call from lead detail',
      'Transcript and summary of recorded calls on Growth and Pro',
      'One history per lead with outcomes and notes',
      'Listen again, or search the transcript for a word',
      'Calls that ring in the browser, then on your own phone',
    ],
    outcome:
      'AEs close with full context. Managers review calls asynchronously instead of joining live.',
  },
  'revenue-ops': {
    slug: 'revenue-ops',
    eyebrow: 'Revenue Ops',
    title: 'Call data that',
    titleAccent: 'stays clean by default.',
    description:
      'RevOps runs on clean call objects, consistent dispositions, and exportable metrics. GrowthDialer writes structured records by default — not free-text chaos.',
    pains: [
      {
        title: 'Dirty activity data',
        body: 'Manual logging creates duplicate tasks and missing durations. Every outbound call registers once with standardized outcomes.',
      },
      {
        title: 'No funnel visibility',
        body: 'Reports show connects, meetings booked, and talk time by rep, period, and outcome.',
      },
      {
        title: 'Integration backlog',
        body: 'CRM connectors are in development, HubSpot first. Until yours ships, CSV export keeps every record portable.',
      },
    ],
    capabilities: [
      'The same call outcomes for the whole team',
      'Every call and recording in one place, filtered by person',
      'Reports by day, hour, person, and number',
      'CSV lead import with field mapping',
      'CRM connectors in development — join the waitlist',
    ],
    outcome:
      'RevOps gets one dialer that respects data hygiene — and a straight answer on what’s live versus roadmap.',
  },
  agencies: {
    slug: 'agencies',
    eyebrow: 'Agencies',
    title: 'One dialer.',
    titleAccent: 'A list for every client.',
    description:
      'Agencies running outbound for many brands keep a lead list per client and a number per rep, and export each client’s calls for the report.',
    pains: [
      {
        title: 'Client lists mixed up',
        body: 'Each client’s leads stay in their own list, and reps call one list at a time.',
      },
      {
        title: 'Per-seat pricing stacks up',
        body: `Per-seat plans (${PRICING_SUMMARY}) scale by team size — not per-client platform fees.`,
      },
      {
        title: 'Proof of performance',
        body: 'Export calls with their outcomes as CSV, so clients see the work without getting a login.',
      },
    ],
    capabilities: [
      'A lead list per client',
      'Roles for owner, managers, and reps',
      'Phone numbers given to each person',
      'Team invites by email',
      'Recordings for quality checks and client reports',
    ],
    outcome:
      'Agencies import a new client’s list in minutes and hand reps a dialer they already know.',
  },
  enterprise: {
    slug: 'enterprise',
    eyebrow: 'Enterprise',
    title: 'Outbound at scale',
    titleAccent: 'with straight answers.',
    description:
      'Enterprise sales orgs need straight answers about what ships today versus what’s roadmap — and a dialer built to pass procurement and security review.',
    pains: [
      {
        title: 'Procurement needs facts',
        body: 'We document live features (dialer, recordings, AI summaries, AI Receptionist) separately from waitlist integrations and roadmap items.',
      },
      {
        title: 'Global teams',
        body: 'WebRTC dialing from the browser — no desktop installer. Reps dial from managed laptops with standard headset hardware.',
      },
      {
        title: 'Compliance',
        body: 'Recording notices, a do-not-call list, and calling hours are checked on every call, and every call stays on the lead’s history.',
      },
    ],
    capabilities: [
      'Growth and Pro plans, with annual billing',
      'Browser-based voice with purchased local numbers',
      'Number health from your own calls, with a daily cap per number',
      'Custom onboarding and security questionnaire support',
      'API and webhooks on the roadmap — talk to us about SLAs',
    ],
    outcome:
      'Talk to us about seat volume, CRM requirements, and deployment timeline — we will not oversell what is not live.',
  },
};
