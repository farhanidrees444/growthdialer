/**
 * The AI Team org chart: Founder → Mark (chief of staff) → department heads
 * → sub-agents. Each sub-agent owns a set of finding kinds, has a trigger
 * (schedule or live event), a written limit on what it may do alone, and a
 * stage (live now or planned).
 *
 * Pure logic (no imports beyond types) so it runs under node --test.
 */
import type { AgentId } from './agents.ts';

export type SubAgentStage = 'live' | 'next' | 'planned';
export type Trigger = 'daily' | 'hourly' | 'five' | 'event';
/** draft: writes suggestions only. safe-auto: may do the listed safe actions alone once switched on. */
export type Autonomy = 'draft' | 'safe-auto';

export interface SubAgent {
  id: string;
  name: string;
  head: Exclude<AgentId, 'mark'> | 'mark';
  job: string;
  trigger: Trigger;
  /** Live events it reacts to, when trigger is 'event'. */
  events?: string[];
  autonomy: Autonomy;
  /** What it may do without the founder. Empty = nothing, drafts only. */
  mayDoAlone: string[];
  /** Always needs the founder's Approve. */
  needsYou: string[];
  /** Finding kinds (lib/logic/agent-rules.ts) this sub-agent produces. */
  kinds: string[];
  stage: SubAgentStage;
}

const MONEY_RULES = ['Money, refunds, discounts, plan or price changes', 'A first message to any customer'];

export const SUB_AGENTS: SubAgent[] = [
  // Mark
  {
    id: 'brief',
    name: 'Daily brief',
    head: 'mark',
    job: 'Morning summary of what the team found and what needs you today.',
    trigger: 'daily',
    autonomy: 'draft',
    mayDoAlone: [],
    needsYou: [],
    kinds: ['daily_brief', 'overdue_reminder'],
    stage: 'live',
  },
  // Jake: customers
  {
    id: 'onboarding',
    name: 'Onboarding',
    head: 'jake',
    job: 'Takes each new signup to a number, leads and the first connected call.',
    trigger: 'event',
    events: ['signup', 'number bought', 'leads imported', 'first call'],
    autonomy: 'safe-auto',
    mayDoAlone: ['Welcome and setup-help emails from approved templates'],
    needsYou: MONEY_RULES,
    kinds: [],
    stage: 'next',
  },
  {
    id: 'trial-to-paid',
    name: 'Trial to paid',
    head: 'jake',
    job: 'Finds trials ready to convert and drafts the right nudge before the trial ends.',
    trigger: 'event',
    events: ['trial ends in 2 days', 'first connected call'],
    autonomy: 'draft',
    mayDoAlone: [],
    needsYou: MONEY_RULES,
    kinds: [],
    stage: 'next',
  },
  {
    id: 'churn-saver',
    name: 'Churn saver',
    head: 'jake',
    job: 'Spots paying accounts that stopped calling and drafts a save message.',
    trigger: 'daily',
    autonomy: 'draft',
    mayDoAlone: [],
    needsYou: MONEY_RULES,
    kinds: ['cancelling'],
    stage: 'planned',
  },
  // Paul: tech
  {
    id: 'call-quality',
    name: 'Call quality',
    head: 'paul',
    job: 'Watches failed calls, stuck set-ups and phone numbers about to be released.',
    trigger: 'five',
    autonomy: 'draft',
    mayDoAlone: [],
    needsYou: ['Buying or releasing numbers'],
    kinds: ['failed_calls_spike', 'no_calls_after_signup', 'number_releasing', 'stalled_sequences'],
    stage: 'live',
  },
  {
    id: 'deploy-watch',
    name: 'Deploy watcher',
    head: 'paul',
    job: 'Alerts on failed deploys and webhook errors.',
    trigger: 'five',
    autonomy: 'draft',
    mayDoAlone: [],
    needsYou: ['Rollbacks and config changes'],
    kinds: ['deploy_failed', 'webhook_errors'],
    stage: 'live',
  },
  {
    id: 'site-doctor',
    name: 'Site doctor',
    head: 'paul',
    job: 'Opens every website page and the app’s key pages: errors, slow pages, missing titles, descriptions, canonicals, share images and noindex.',
    trigger: 'hourly',
    autonomy: 'draft',
    mayDoAlone: [],
    needsYou: ['Code changes and redeploys'],
    kinds: ['page_broken', 'page_slow', 'page_seo'],
    stage: 'live',
  },
  // Ava: marketing
  {
    id: 'leads',
    name: 'Website leads',
    head: 'ava',
    job: 'Flags every website lead not answered within 15 minutes, with a tailored reply draft. (The website already sends the instant thank-you.)',
    trigger: 'five',
    autonomy: 'draft',
    mayDoAlone: [],
    needsYou: ['The personal reply', 'Pricing or custom offers'],
    kinds: ['lead_waiting'],
    stage: 'live',
  },
  {
    id: 'seo',
    name: 'SEO and blog',
    head: 'ava',
    job: 'Keeps posts fresh and passing SEO checks; drafts updates.',
    trigger: 'daily',
    autonomy: 'draft',
    mayDoAlone: [],
    needsYou: ['Publishing anything'],
    kinds: ['seo_issues', 'post_stale', 'blog_gap'],
    stage: 'live',
  },
  {
    id: 'competitors',
    name: 'Competitor watch',
    head: 'ava',
    job: 'Tracks competitor pricing and feature pages for changes.',
    trigger: 'daily',
    autonomy: 'draft',
    mayDoAlone: [],
    needsYou: ['Changing our prices or claims'],
    kinds: [],
    stage: 'planned',
  },
  // Finn: finance
  {
    id: 'payments',
    name: 'Payments',
    head: 'finn',
    job: 'Catches failed payments within minutes and drafts the reminder.',
    trigger: 'five',
    autonomy: 'draft',
    mayDoAlone: [],
    needsYou: ['Sending the reminder', 'Refunds, credits, discounts', 'Cancelling or pausing an account'],
    kinds: ['failed_payment'],
    stage: 'live',
  },
  {
    id: 'metrics',
    name: 'Metrics',
    head: 'finn',
    job: 'MRR, churn against the 3% goal, profit, expenses and the voice balance.',
    trigger: 'five',
    autonomy: 'draft',
    mayDoAlone: [],
    needsYou: [],
    kinds: ['revenue_drop', 'negative_profit', 'expenses_missing', 'low_balance'],
    stage: 'live',
  },
];

export const HEAD_ORDER = ['jake', 'paul', 'ava', 'finn'] as const;

export function subAgentsOf(head: SubAgent['head']): SubAgent[] {
  return SUB_AGENTS.filter((s) => s.head === head);
}

/** Which sub-agent owns a finding kind (null when none claims it). */
export function subAgentForKind(kind: string): SubAgent | null {
  return SUB_AGENTS.find((s) => s.kinds.includes(kind)) ?? null;
}

export const STAGE_LABEL: Record<SubAgentStage, string> = {
  live: 'Live',
  next: 'Building next',
  planned: 'Planned',
};

export const TRIGGER_LABEL: Record<Trigger, string> = {
  daily: 'Daily',
  hourly: 'Hourly',
  five: 'Every 5 minutes',
  event: 'On live events',
};
