/**
 * The AI Team: who the agents are, what a finding is, the decision state
 * machine, Mark's inbox tabs and the 14-day run grid.
 *
 * Pure logic (no imports, no I/O) so it runs under
 * `node --experimental-strip-types --test`. The rules that produce findings
 * live in lib/logic/agent-rules.ts; storage in lib/data/agents.ts.
 *
 * Safety model: agents only READ product data and WRITE suggestions into the
 * console's own tables. Nothing is sent to a customer and nothing in the
 * product changes. Approving a suggestion only records the decision
 * ("draft only"): the founder sends any message himself.
 */

const DAY_MS = 86_400_000;

export const AGENT_IDS = ['mark', 'paul', 'jake', 'ava', 'finn'] as const;
export type AgentId = (typeof AGENT_IDS)[number];

export function isAgentId(v: unknown): v is AgentId {
  return typeof v === 'string' && (AGENT_IDS as readonly string[]).includes(v);
}

export const FINDING_CATEGORIES = ['customers', 'money', 'tech', 'marketing', 'day'] as const;
export type FindingCategory = (typeof FINDING_CATEGORIES)[number];

export const FINDING_STATUSES = ['new', 'approved', 'rejected', 'snoozed', 'done'] as const;
export type FindingStatus = (typeof FINDING_STATUSES)[number];

export interface AgentDef {
  id: AgentId;
  name: string;
  role: string;
  /** One line under the name. */
  tagline: string;
  /** Longer role description for the agent page. */
  description: string;
  owns: string[];
  /** Default inbox category for this agent's findings. */
  category: FindingCategory;
  /** Human schedule text (the cron itself is in vercel.json). */
  schedule: string;
  /** Avatar colour (hex). */
  color: string;
}

export const AGENTS: Record<AgentId, AgentDef> = {
  mark: {
    id: 'mark',
    name: 'Mark',
    role: 'Chief of staff',
    tagline: 'One inbox for everything the team found.',
    description:
      'Mark collects what every other agent found into one inbox, writes the daily brief and keeps your own reminders in view. He decides nothing on his own: every item waits for you.',
    owns: ['Daily brief across the team', 'Overdue reminders and meetings', 'The single inbox (Everything / Needs you / by area)', 'Decision log'],
    category: 'day',
    schedule: 'Daily, after the other agents',
    color: '#111318',
  },
  paul: {
    id: 'paul',
    name: 'Paul',
    role: 'Tech support engineer',
    tagline: 'Finds problems before customers report them.',
    description:
      'Paul watches the product for silent failures: accounts that are fully set up (number and leads) but never manage to call, failed-call spikes, phone numbers about to be released, webhook processing errors, stalled sequences and failed deploys.',
    owns: [
      'Set-up accounts (number + leads) with no call 3 days after signup',
      'Failed-call spikes (last 24 h vs the 7-day average)',
      'Phone numbers releasing within 3 days',
      'Webhook processing errors (last 24 h)',
      'Stalled sequence steps',
      'Failed production deploys',
    ],
    category: 'tech',
    schedule: 'Daily',
    color: '#0284C7',
  },
  jake: {
    id: 'jake',
    name: 'Jake',
    role: 'Account manager',
    tagline: 'Moves every trial from signup to paid.',
    description:
      'Jake tracks every new account through signup → number → leads → first call → connected → paid, flags the ones that are stuck longer than they should be and drafts the next message for each. He never sends it.',
    owns: ['Trial pipeline by stage', 'Stuck accounts (per stage time limits)', 'Trials ending in 2 days that are ready to convert', 'Next-message drafts'],
    category: 'customers',
    schedule: 'Daily',
    color: '#16A34A',
  },
  ava: {
    id: 'ava',
    name: 'Ava',
    role: 'Marketing',
    tagline: 'Website leads, content freshness and SEO.',
    description:
      'Ava makes sure no website lead waits for a reply, the blog keeps shipping and each post passes the basic SEO checks (title, description, canonical, OG image, sitemap).',
    owns: ['Website leads waiting more than 24 h (with a reply draft)', 'Blog freshness (days since the last post)', 'SEO checks per post', 'Posts older than 6 months to refresh'],
    category: 'marketing',
    schedule: 'Daily',
    color: '#9333EA',
  },
  finn: {
    id: 'finn',
    name: 'Finn',
    role: 'Finance',
    tagline: 'MRR, churn, failed payments and expenses.',
    description:
      'Finn watches the money: MRR churn against the 3% goal and 5% limit, failed payments, accounts set to cancel, this month’s expenses and profit, and the voice balance.',
    owns: ['MRR churn vs 3% goal / 5% limit', 'Failed payments (with a dunning draft)', 'Accounts cancelling at period end', 'Expenses entered and profit', 'Voice balance'],
    category: 'money',
    schedule: 'Daily',
    color: '#D97706',
  },
};

/** Run order: Mark last, because his brief summarises the others. */
export const RUN_ORDER: AgentId[] = ['paul', 'jake', 'ava', 'finn', 'mark'];

/** What a rule produces. Snake-case columns are added when it is stored. */
export interface FindingDraft {
  agent: AgentId;
  kind: string;
  category: FindingCategory;
  title: string;
  detailsMd: string;
  evidence: Record<string, unknown>;
  /** 0–100. */
  confidence: number;
  /** Stable per problem, so a daily run updates instead of duplicating. */
  dedupeKey: string;
  /** Needs a founder decision (vs FYI). */
  needsYou: boolean;
  /** What approving means, e.g. "Send this email yourself". */
  proposal: string;
  /** Message draft (never sent automatically). */
  draftMd?: string | null;
  /** Customer id, lead id, … for "View user". */
  subjectRef?: string | null;
}

/** A stored finding (admin_agent_findings). */
export interface FindingRow {
  id: string;
  agent: AgentId;
  kind: string;
  category: FindingCategory;
  title: string;
  details_md: string;
  draft_md: string | null;
  draft_by: string | null;
  proposal: string | null;
  evidence: Record<string, unknown> | null;
  confidence: number;
  needs_you: boolean;
  subject_ref: string | null;
  status: FindingStatus;
  snoozed_until: string | null;
  dedupe_key: string;
  created_at: string;
  updated_at: string;
  decided_at: string | null;
}

export function clampConfidence(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function ms(iso: string | null | undefined): number {
  return iso ? Date.parse(iso) : NaN;
}

// ─── Decision state machine ───────────────────────────────────────────

export const DECISION_ACTIONS = ['approve', 'reject', 'snooze', 'info', 'done', 'reopen'] as const;
export type DecisionAction = (typeof DECISION_ACTIONS)[number];

export function isDecisionAction(v: unknown): v is DecisionAction {
  return typeof v === 'string' && (DECISION_ACTIONS as readonly string[]).includes(v);
}

export interface DecisionPatch {
  status: FindingStatus;
  decided_at: string | null;
  snoozed_until: string | null;
}

export type DecisionResult = { ok: true; patch: DecisionPatch; log: string } | { ok: false; error: string };

/** Allowed actions per status. "info" keeps the item waiting and asks the agent for more. */
const ALLOWED: Record<FindingStatus, readonly DecisionAction[]> = {
  new: ['approve', 'reject', 'snooze', 'info', 'done'],
  snoozed: ['approve', 'reject', 'snooze', 'info', 'done', 'reopen'],
  approved: ['done', 'reopen', 'snooze'],
  rejected: ['reopen'],
  done: ['reopen'],
};

export function allowedActions(status: FindingStatus): readonly DecisionAction[] {
  return ALLOWED[status] ?? [];
}

/**
 * Apply a founder decision. Pure: returns the column patch and a log line
 * (stored as a founder message), or an error for an invalid transition.
 */
export function decide(
  row: Pick<FindingRow, 'status' | 'snoozed_until'>,
  action: DecisionAction,
  now: number,
  opts: { until?: number } = {},
): DecisionResult {
  if (!allowedActions(row.status).includes(action)) {
    return { ok: false, error: `Cannot ${action} an item that is ${row.status}.` };
  }
  const at = new Date(now).toISOString();
  switch (action) {
    case 'approve':
      return { ok: true, patch: { status: 'approved', decided_at: at, snoozed_until: null }, log: 'Approved. Draft only: nothing was sent.' };
    case 'reject':
      return { ok: true, patch: { status: 'rejected', decided_at: at, snoozed_until: null }, log: 'Rejected.' };
    case 'done':
      return { ok: true, patch: { status: 'done', decided_at: at, snoozed_until: null }, log: 'Marked done.' };
    case 'reopen':
      return { ok: true, patch: { status: 'new', decided_at: null, snoozed_until: null }, log: 'Reopened.' };
    case 'info':
      return {
        ok: true,
        patch: { status: 'new', decided_at: null, snoozed_until: row.status === 'snoozed' ? null : row.snoozed_until },
        log: 'Asked for more information.',
      };
    case 'snooze': {
      const until = opts.until;
      if (until == null || !Number.isFinite(until) || until <= now) return { ok: false, error: 'Pick a snooze time in the future.' };
      if (until > now + 400 * DAY_MS) return { ok: false, error: 'Snooze for at most about a year.' };
      return {
        ok: true,
        patch: { status: 'snoozed', decided_at: at, snoozed_until: new Date(until).toISOString() },
        log: `Snoozed until ${new Date(until).toISOString().slice(0, 16).replace('T', ' ')} UTC.`,
      };
    }
  }
}

/** Waiting for the founder: new, or snoozed and the snooze is over. */
export function isWaiting(row: Pick<FindingRow, 'status' | 'snoozed_until'>, now: number): boolean {
  if (row.status === 'new') return true;
  if (row.status === 'snoozed') {
    const t = ms(row.snoozed_until);
    return !Number.isFinite(t) || t <= now;
  }
  return false;
}

/** Still open (waiting, or approved and not done yet). */
export function isOpen(row: Pick<FindingRow, 'status' | 'snoozed_until'>, now: number): boolean {
  return isWaiting(row, now) || row.status === 'approved';
}

/** Decision deck order: needs-you first, then confidence, then newest. */
export function decisionQueue<T extends Pick<FindingRow, 'status' | 'snoozed_until' | 'confidence' | 'needs_you' | 'updated_at'>>(
  rows: readonly T[],
  now: number,
): T[] {
  return rows
    .filter((r) => isWaiting(r, now))
    .sort(
      (a, b) =>
        Number(b.needs_you) - Number(a.needs_you) ||
        b.confidence - a.confidence ||
        (ms(b.updated_at) || 0) - (ms(a.updated_at) || 0),
    );
}

// ─── Storing a run ─────────────────────────────────────────────────────

export type MergeOp =
  | { op: 'insert' }
  | { op: 'update' }
  /** The founder already rejected it or marked it done: leave it alone. */
  | { op: 'skip' };

/** What to do with a fresh draft given the stored row with the same dedupe key. */
export function mergeOp(existing: Pick<FindingRow, 'status'> | null | undefined): MergeOp {
  if (!existing) return { op: 'insert' };
  if (existing.status === 'rejected' || existing.status === 'done') return { op: 'skip' };
  return { op: 'update' };
}

/**
 * Open findings of an agent that this run no longer produced: the problem
 * went away (the user made a call, the lead was answered…). Only items
 * still waiting are closed; approved ones stay until the founder marks them done.
 */
export function staleFindingIds(
  stored: readonly Pick<FindingRow, 'id' | 'agent' | 'dedupe_key' | 'status' | 'snoozed_until'>[],
  agent: AgentId,
  currentKeys: ReadonlySet<string>,
): string[] {
  return stored
    .filter((r) => r.agent === agent && (r.status === 'new' || r.status === 'snoozed') && !currentKeys.has(r.dedupe_key))
    .map((r) => r.id);
}

// ─── Mark's inbox ──────────────────────────────────────────────────────

export const INBOX_TABS = ['everything', 'needs_you', 'customers', 'money', 'tech', 'marketing', 'day'] as const;
export type InboxTab = (typeof INBOX_TABS)[number];

export const INBOX_TAB_LABEL: Record<InboxTab, string> = {
  everything: 'Everything',
  needs_you: 'Needs you',
  customers: 'Customers',
  money: 'Money',
  tech: 'Tech',
  marketing: 'Marketing & social',
  day: 'My day',
};

export function isInboxTab(v: unknown): v is InboxTab {
  return typeof v === 'string' && (INBOX_TABS as readonly string[]).includes(v);
}

export function inInboxTab(row: Pick<FindingRow, 'status' | 'snoozed_until' | 'category' | 'needs_you'>, tab: InboxTab, now: number): boolean {
  if (!isOpen(row, now)) return false;
  if (tab === 'everything') return true;
  if (tab === 'needs_you') return row.needs_you && isWaiting(row, now);
  return row.category === tab;
}

export function inboxCounts(rows: readonly Pick<FindingRow, 'status' | 'snoozed_until' | 'category' | 'needs_you'>[], now: number): Record<InboxTab, number> {
  const out = Object.fromEntries(INBOX_TABS.map((t) => [t, 0])) as Record<InboxTab, number>;
  for (const r of rows) for (const t of INBOX_TABS) if (inInboxTab(r, t, now)) out[t]++;
  return out;
}

// ─── Run history ───────────────────────────────────────────────────────

export interface RunRowLike {
  started_at: string;
  finished_at?: string | null;
  status: string;
}

export type GridCell = { day: string; status: 'ok' | 'error' | 'running' | 'none'; runs: number };

/**
 * One cell per UTC day, oldest first, ending today. A day shows its last
 * run's outcome (a retry that succeeded turns the day green).
 */
export function runGrid(runs: readonly RunRowLike[], days: number, now: number): GridCell[] {
  const today = now - (((now % DAY_MS) + DAY_MS) % DAY_MS);
  const byDay = new Map<string, { last: number; status: string; runs: number }>();
  for (const r of runs) {
    const t = ms(r.started_at);
    if (!Number.isFinite(t)) continue;
    const key = new Date(t).toISOString().slice(0, 10);
    const cur = byDay.get(key);
    if (!cur) byDay.set(key, { last: t, status: r.status, runs: 1 });
    else {
      cur.runs++;
      if (t >= cur.last) {
        cur.last = t;
        cur.status = r.status;
      }
    }
  }
  const out: GridCell[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const key = new Date(today - i * DAY_MS).toISOString().slice(0, 10);
    const hit = byDay.get(key);
    const status: GridCell['status'] = !hit ? 'none' : hit.status === 'ok' ? 'ok' : hit.status === 'running' ? 'running' : 'error';
    out.push({ day: key, status, runs: hit?.runs ?? 0 });
  }
  return out;
}

/** Scheduler health for the status strip: a successful run in the last `maxAgeH` hours. */
export function schedulerOnline(runs: readonly RunRowLike[], now: number, maxAgeH = 26): boolean {
  return runs.some((r) => r.status === 'ok' && Number.isFinite(ms(r.started_at)) && ms(r.started_at) >= now - maxAgeH * 3_600_000);
}

export const CATEGORY_LABEL: Record<FindingCategory, string> = {
  customers: 'Customers',
  money: 'Money',
  tech: 'Tech',
  marketing: 'Marketing & social',
  day: 'My day',
};

/** Agent's answer to "need more info": the evidence behind the finding, spelled out. */
export function explainFinding(row: Pick<FindingRow, 'agent' | 'kind' | 'evidence' | 'confidence' | 'proposal' | 'updated_at'>): string {
  const name = AGENTS[row.agent]?.name ?? row.agent;
  const facts = Object.entries(row.evidence ?? {})
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .slice(0, 20)
    .map(([k, v]) => {
      const label = k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();
      const value = typeof v === 'object' ? JSON.stringify(v) : String(v);
      return `- ${label}: ${value.length > 200 ? `${value.slice(0, 200)}…` : value}`;
    });
  return [
    `${name} here. This is a “${row.kind.replace(/_/g, ' ')}” check, last confirmed ${String(row.updated_at).slice(0, 16).replace('T', ' ')} UTC, confidence ${row.confidence}%.`,
    '',
    facts.length ? 'What I saw:' : 'No extra data was recorded for this one.',
    ...facts,
    '',
    row.proposal ? `My suggestion: ${row.proposal}` : '',
    'Nothing has been sent or changed. Approve to keep it on your list, reject to drop it.',
  ]
    .filter((l, i, a) => !(l === '' && a[i - 1] === ''))
    .join('\n')
    .trim();
}
