/**
 * Deterministic agent rules over a snapshot of real product data. No LLM,
 * no I/O: the snapshot is built in lib/data/agent-snapshot.ts and every rule
 * is unit tested (tests/agents.test.mjs).
 *
 * Drafts are written for customers to read, so they never name
 * infrastructure vendors (voice service, billing portal, …).
 */
import type { AgentId, FindingDraft } from './agents.ts';
import { siteDoctorRules, type PageCheck } from './site-doctor.ts';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

// ─── Snapshot ──────────────────────────────────────────────────────────

export interface AccountSnap {
  id: string;
  email: string;
  createdAt: string;
  lastCallAt: string | null;
  paying: boolean;
  trial: boolean;
  failed: boolean;
  cancelling: boolean;
  /** Subscription status (canceled, active, …); null without a row. */
  status: string | null;
  /** End of the trial / current period. */
  periodEnd: string | null;
  plan: string;
  mrr: number;
  /** Activation facts; null when not checked (older or paying accounts). */
  hasNumber: boolean | null;
  hasLeads: boolean | null;
  placedCall: boolean | null;
  connectedCall: boolean | null;
}

export interface LeadSnap {
  id: string;
  name: string;
  email: string;
  company: string;
  createdAt: string;
  status: string | null;
  intent: string;
  message: string;
}

export interface PostSnap {
  slug: string;
  title: string | null;
  updated: string | null;
  issues: string[];
}

export interface ReminderSnap {
  id: string;
  title: string;
  /** Effective due time (snooze applied). */
  dueAt: string;
  link: string | null;
}

export interface ReleasingNumberSnap {
  userId: string;
  email: string | null;
  releaseAt: string | null;
}

export interface AgentSnapshot {
  now: number;
  accounts: AccountSnap[] | null;
  calls: { failed24h: number | null; total24h: number | null; failed7d: number | null; total7d: number | null };
  numbersReleasing: ReleasingNumberSnap[] | null;
  webhookFailures24h: { count: number; lastError: string | null; lastAt: string | null } | null;
  stalledSequences: number | null;
  deploy: { id: string; state: string; message: string | null; sha: string | null; createdAt: number; url: string | null } | null;
  leads: LeadSnap[] | null;
  posts: PostSnap[] | null;
  money: {
    mrr: number;
    churnPct: number | null;
    churnBase: number;
    cancelledLast30: number;
    revenueLastMonth: number | null;
    expectedThisMonth: number | null;
  } | null;
  expenses: { thisMonth: number; entered: boolean } | null;
  balanceUsd: number | null;
  reminders: ReminderSnap[] | null;
  /** Site doctor crawl; null when this run did not crawl. */
  pages?: PageCheck[] | null;
}

// ─── Thresholds ────────────────────────────────────────────────────────

export const RULES = {
  /** Paul: set-up account (has a number) with no call this long after signup. */
  noCallAfterSignupDays: 3,
  noCallLookbackDays: 21,
  failedSpikeMin: 5,
  failedSpikeShare: 0.2,
  failedSpikeVsAvg: 2,
  /** Jake: days an account may sit in a stage before it is "stuck". */
  stageLimitDays: { signup: 1, number: 2, leads: 3, first_call: 5, connected: 7 } as Record<string, number>,
  pipelineLookbackDays: 30,
  trialEndingDays: 2,
  /** Ava */
  /** Real time: a website lead with no reply after 15 minutes. */
  leadReplyHours: 0.25,
  blogGapDays: 21,
  postStaleDays: 180,
  maxSeoFindings: 10,
  maxStaleFindings: 5,
  /** Finn */
  churnGoalPct: 3,
  churnLimitPct: 5,
  balanceAlertUsd: 10,
  expensesDueDay: 3,
  /** Per-agent cap on per-account findings, so one bad day does not flood the inbox. */
  maxPerAccount: 25,
};

const dayKey = (now: number) => new Date(now).toISOString().slice(0, 10);
const monthKey = (now: number) => new Date(now).toISOString().slice(0, 7);
function isoWeek(now: number): string {
  const d = new Date(now);
  const day = (d.getUTCDay() + 6) % 7;
  const thursday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 3));
  const firstThursday = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((thursday.getTime() - firstThursday.getTime()) / DAY_MS - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
  return `${thursday.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}
const ms = (iso: string | null | undefined) => (iso ? Date.parse(iso) : NaN);
const daysSince = (iso: string | null | undefined, now: number) => (now - ms(iso)) / DAY_MS;
const usd = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** "jane.doe@acme.com" → "Jane". */
export function firstNameFromEmail(email: string | null | undefined): string | null {
  const local = String(email ?? '').split('@')[0] ?? '';
  const part = local.split(/[._+\-0-9]/).find((p) => p.length >= 2);
  return part ? part[0].toUpperCase() + part.slice(1).toLowerCase() : null;
}

function hello(email: string | null | undefined, name?: string | null): string {
  const n = (name ?? '').trim().split(/\s+/)[0] || firstNameFromEmail(email);
  return n ? `Hi ${n},` : 'Hi there,';
}

/** An account that left (cancelled subscription and not paying). */
function churned(a: AccountSnap): boolean {
  return !a.paying && a.status === 'canceled';
}

// ─── Paul: tech support engineer ───────────────────────────────────────

export function paulRules(s: AgentSnapshot): FindingDraft[] {
  const out: FindingDraft[] = [];
  const now = s.now;

  // Fully set up (line + leads) but no call 3+ days after signup → likely a
  // technical blocker. Accounts still missing a number or leads are Jake's.
  if (s.accounts) {
    const stuck = s.accounts
      .filter((a) => {
        const age = daysSince(a.createdAt, now);
        return (
          age >= RULES.noCallAfterSignupDays &&
          age <= RULES.noCallLookbackDays &&
          a.hasNumber === true &&
          a.hasLeads === true &&
          !a.lastCallAt &&
          a.placedCall !== true &&
          !churned(a)
        );
      })
      .sort((a, b) => ms(a.createdAt) - ms(b.createdAt))
      .slice(0, RULES.maxPerAccount);
    for (const a of stuck) {
      const age = Math.floor(daysSince(a.createdAt, now));
      out.push({
        agent: 'paul',
        kind: 'no_calls_after_signup',
        category: 'tech',
        title: `${a.email}: set up (line + leads) but no call ${age} days after signup`,
        detailsMd: [
          `Signed up ${age} days ago, has a line to call from (own or trial number) and imported leads, but has not placed a single call.`,
          `That usually means something blocked them: microphone permission, browser or caller ID.`,
          '',
          `- Plan: ${a.plan}`,
        ].join('\n'),
        evidence: { userId: a.id, createdAt: a.createdAt, hasNumber: a.hasNumber, hasLeads: a.hasLeads, lastCallAt: a.lastCallAt },
        confidence: clamp(75 + Math.min(20, (age - RULES.noCallAfterSignupDays) * 4)),
        dedupeKey: `paul:no_calls:${a.id}`,
        needsYou: true,
        proposal: 'Reach out with a quick “anything blocking you?” note (draft below).',
        draftMd: [
          hello(a.email),
          '',
          'I noticed your number and leads are set up but no calls have gone out yet. Is anything getting in the way, like microphone access in the browser or caller ID?',
          '',
          'Reply here and I will help you get the first call out today.',
        ].join('\n'),
        subjectRef: a.id,
      });
    }
  }

  // Failed-call spike.
  const { failed24h, total24h, failed7d } = s.calls;
  if (failed24h != null && failed24h >= RULES.failedSpikeMin) {
    const share = total24h ? failed24h / total24h : null;
    const avg = failed7d != null ? failed7d / 7 : null;
    const vsAvg = avg && avg > 0 ? failed24h / avg : null;
    if ((share != null && share >= RULES.failedSpikeShare) || (vsAvg != null && vsAvg >= RULES.failedSpikeVsAvg) || avg === 0) {
      out.push({
        agent: 'paul',
        kind: 'failed_calls_spike',
        category: 'tech',
        title: `Failed calls spiking: ${failed24h} in the last 24 h`,
        detailsMd: [
          `- Failed in the last 24 h: **${failed24h}**${total24h ? ` of ${total24h} (${Math.round((share ?? 0) * 100)}%)` : ''}`,
          avg != null ? `- 7-day daily average: ${avg.toFixed(1)}${vsAvg ? ` (${vsAvg.toFixed(1)}× today)` : ''}` : '',
          '',
          'Check the voice service status, caller ID verification and the latest deploy.',
        ]
          .filter(Boolean)
          .join('\n'),
        evidence: { failed24h, total24h, failed7d, share, vsAvg },
        confidence: clamp(60 + (share ?? 0) * 100 + (vsAvg ?? 0) * 5),
        dedupeKey: `paul:failed_spike:${dayKey(now)}`,
        needsYou: true,
        proposal: 'Investigate the failed calls today.',
      });
    }
  }

  // Numbers releasing soon.
  for (const n of (s.numbersReleasing ?? []).slice(0, RULES.maxPerAccount)) {
    const when = n.releaseAt ? new Date(n.releaseAt).toISOString().slice(0, 10) : 'soon';
    out.push({
      agent: 'paul',
      kind: 'number_releasing',
      category: 'customers',
      title: `${n.email ?? n.userId}: phone number releases ${when}`,
      detailsMd: `The account has no plan that covers its number, so the nightly job will release it around **${when}**. Once released, the number may be gone for good.`,
      evidence: { userId: n.userId, releaseAt: n.releaseAt },
      confidence: 85,
      dedupeKey: `paul:release:${n.userId}:${n.releaseAt ? n.releaseAt.slice(0, 10) : 'soon'}`,
      needsYou: true,
      proposal: 'Warn the customer before the number is released (draft below).',
      draftMd: [
        hello(n.email),
        '',
        `Heads-up: your GrowthDialer phone number will be released on ${when} because there is no active plan on the account. If you want to keep it, pick a plan before then and it stays yours.`,
      ].join('\n'),
      subjectRef: n.userId,
    });
  }

  // Webhook processing errors.
  const w = s.webhookFailures24h;
  if (w && w.count > 0) {
    out.push({
      agent: 'paul',
      kind: 'webhook_errors',
      category: 'tech',
      title: `${w.count} webhook event${w.count === 1 ? '' : 's'} failed to process in the last 24 h`,
      detailsMd: [
        `Telephony webhook events marked **failed** since ${new Date(now - DAY_MS).toISOString().slice(0, 16).replace('T', ' ')} UTC.`,
        w.lastError ? `\nLast error: \`${w.lastError.slice(0, 300)}\`` : '',
      ].join(''),
      evidence: { count: w.count, lastError: w.lastError, lastAt: w.lastAt },
      confidence: w.count >= 3 ? 85 : 65,
      dedupeKey: `paul:webhooks:${dayKey(now)}`,
      needsYou: true,
      proposal: 'Look at the failed events in the product logs.',
    });
  }

  if (s.stalledSequences != null && s.stalledSequences > 0) {
    out.push({
      agent: 'paul',
      kind: 'stalled_sequences',
      category: 'tech',
      title: `${s.stalledSequences} sequence step${s.stalledSequences === 1 ? '' : 's'} overdue by more than a day`,
      detailsMd: 'Active sequence enrollments whose next action was due more than 24 hours ago. Either the scheduler is not running or reps are not working their queue.',
      evidence: { stalledSequences: s.stalledSequences },
      confidence: s.stalledSequences >= 10 ? 80 : 60,
      dedupeKey: `paul:sequences:${dayKey(now)}`,
      needsYou: false,
      proposal: 'Check the sequence scheduler and the busiest workspaces.',
    });
  }

  if (s.deploy && s.deploy.state === 'ERROR') {
    out.push({
      agent: 'paul',
      kind: 'deploy_failed',
      category: 'tech',
      title: `Latest production deploy failed${s.deploy.sha ? ` (${s.deploy.sha})` : ''}`,
      detailsMd: `${s.deploy.message ? `Commit: “${s.deploy.message}”\n\n` : ''}The site keeps serving the previous deploy, but the fix or feature in this commit is not live.`,
      evidence: { ...s.deploy },
      confidence: 95,
      dedupeKey: `paul:deploy:${s.deploy.id}`,
      needsYou: true,
      proposal: 'Open the build log and redeploy.',
    });
  }

  return out;
}

// ─── Jake: account manager ─────────────────────────────────────────────

export const PIPELINE_STAGES = ['signup', 'number', 'leads', 'first_call', 'connected', 'paid'] as const;
export type PipelineStage = (typeof PIPELINE_STAGES)[number];

export const STAGE_LABEL: Record<PipelineStage, string> = {
  signup: 'Signed up',
  number: 'Has a line',
  leads: 'Has leads',
  first_call: 'First call',
  connected: 'Connected',
  paid: 'Paid',
};

/** Furthest stage reached. Unknown activation reads as not reached. */
export function pipelineStage(a: Pick<AccountSnap, 'paying' | 'hasNumber' | 'hasLeads' | 'placedCall' | 'connectedCall' | 'lastCallAt'>): PipelineStage {
  if (a.paying) return 'paid';
  if (a.connectedCall) return 'connected';
  if (a.placedCall || a.lastCallAt) return 'first_call';
  if (a.hasLeads) return 'leads';
  if (a.hasNumber) return 'number';
  return 'signup';
}

/** Accounts Jake manages: not paying, not churned, signed up in the lookback or trialing. */
export function inPipeline(a: AccountSnap, now: number): boolean {
  if (a.paying || churned(a)) return false;
  const age = daysSince(a.createdAt, now);
  return Number.isFinite(age) && age >= 0 && (age <= RULES.pipelineLookbackDays || a.trial);
}

export function pipelineCounts(accounts: readonly AccountSnap[], now: number): Record<PipelineStage, number> {
  const out = Object.fromEntries(PIPELINE_STAGES.map((s) => [s, 0])) as Record<PipelineStage, number>;
  for (const a of accounts) {
    if (a.paying) {
      if (daysSince(a.createdAt, now) <= RULES.pipelineLookbackDays) out.paid++;
      continue;
    }
    if (inPipeline(a, now)) out[pipelineStage(a)]++;
  }
  return out;
}

const NEXT_STEP: Record<Exclude<PipelineStage, 'paid'>, { goal: string; draft: string }> = {
  signup: {
    goal: 'get a phone number',
    draft: 'Welcome to GrowthDialer! The first step is picking a local number, which takes about a minute from Settings → Numbers. Want me to suggest an area code that fits your market?',
  },
  number: {
    goal: 'import leads',
    draft: 'Your number is ready. Next, bring in a list: upload a CSV or connect your CRM and you can start dialing right away. Happy to import your first list for you if you send it over.',
  },
  leads: {
    goal: 'place the first call',
    draft: 'Your leads are in, you are one click away from your first call. Open the dialer, pick the list and press Start. If anything feels off with audio or caller ID, reply and I will jump on it.',
  },
  first_call: {
    goal: 'get a connected conversation',
    draft: 'You have made your first calls, nice. To get more people to pick up, try local presence, calling between 10–11am and 4–5pm their time, and leaving a short voicemail drop. Want a 15-minute session to tune your setup?',
  },
  connected: {
    goal: 'upgrade to a paid plan',
    draft: 'You are already having real conversations with GrowthDialer. Your trial ends soon. Pick a plan to keep your number, leads and call history, and reply if you want help choosing seats.',
  },
};

export function jakeRules(s: AgentSnapshot): FindingDraft[] {
  if (!s.accounts) return [];
  const now = s.now;
  const out: FindingDraft[] = [];
  const candidates = s.accounts.filter((a) => inPipeline(a, now));

  for (const a of candidates) {
    const stage = pipelineStage(a);
    if (stage === 'paid') continue;
    const age = daysSince(a.createdAt, now);
    const limit = RULES.stageLimitDays[stage] ?? 3;
    const trialEndsIn = a.trial && a.periodEnd ? (ms(a.periodEnd) - now) / DAY_MS : null;
    const endingSoon = trialEndsIn != null && trialEndsIn >= 0 && trialEndsIn <= RULES.trialEndingDays;
    const ready = stage === 'connected' && endingSoon;
    if (!ready && age < limit) continue;

    const step = NEXT_STEP[stage];
    const ageTxt = `${Math.floor(age)} day${Math.floor(age) === 1 ? '' : 's'}`;
    out.push({
      agent: 'jake',
      kind: ready ? 'trial_ready_to_convert' : 'stuck_in_stage',
      category: 'customers',
      title: ready
        ? `${a.email}: connected calls, trial ends in ${Math.max(0, Math.ceil(trialEndsIn ?? 0))} d. Ready to convert`
        : `${a.email}: stuck at “${STAGE_LABEL[stage]}” for ${ageTxt}`,
      detailsMd: [
        `Pipeline: ${PIPELINE_STAGES.map((st) => (st === stage ? `**${STAGE_LABEL[st]}**` : STAGE_LABEL[st])).join(' → ')}`,
        '',
        `- Signed up ${ageTxt} ago${a.trial ? ' · on trial' : ''}${trialEndsIn != null ? ` · trial ends in ${trialEndsIn.toFixed(1)} days` : ''}`,
        `- Next step: ${step.goal}`,
        `- Expected within ${limit} day${limit === 1 ? '' : 's'} of signup`,
      ].join('\n'),
      evidence: {
        userId: a.id,
        stage,
        ageDays: Math.round(age * 10) / 10,
        trialEndsInDays: trialEndsIn == null ? null : Math.round(trialEndsIn * 10) / 10,
        hasNumber: a.hasNumber,
        hasLeads: a.hasLeads,
        placedCall: a.placedCall,
        connectedCall: a.connectedCall,
      },
      confidence: clamp(ready ? 90 : 55 + Math.min(30, (age - limit) * 6) + (endingSoon ? 10 : 0)),
      // One finding per account and stage: moving on closes the old one.
      dedupeKey: `jake:${ready ? 'convert' : 'stuck'}:${a.id}:${stage}`,
      needsYou: true,
      proposal: `Send a nudge to ${step.goal} (draft below).`,
      draftMd: `${hello(a.email)}\n\n${step.draft}`,
      subjectRef: a.id,
    });
  }

  return out
    .sort((x, y) => y.confidence - x.confidence)
    .slice(0, RULES.maxPerAccount);
}

// ─── Ava: marketing ────────────────────────────────────────────────────

export function avaRules(s: AgentSnapshot): FindingDraft[] {
  const now = s.now;
  const out: FindingDraft[] = [];

  for (const l of (s.leads ?? []).filter((l) => (l.status ?? 'new') === 'new')) {
    const waitedH = (now - ms(l.createdAt)) / HOUR_MS;
    if (!Number.isFinite(waitedH) || waitedH < RULES.leadReplyHours) continue;
    const days = Math.floor(waitedH / 24);
    out.push({
      agent: 'ava',
      kind: 'lead_waiting',
      category: 'marketing',
      title: `Website lead ${l.name || l.email}${l.company ? ` (${l.company})` : ''} waiting ${days >= 1 ? `${days} d` : waitedH >= 1 ? `${Math.floor(waitedH)} h` : `${Math.max(1, Math.floor(waitedH * 60))} min`}`,
      detailsMd: [`- Intent: ${l.intent || 'contact'}`, `- Email: ${l.email}`, l.message ? `\n> ${l.message.slice(0, 600).replace(/\n/g, '\n> ')}` : ''].join('\n'),
      evidence: { leadId: l.id, createdAt: l.createdAt, intent: l.intent, company: l.company },
      confidence: clamp(75 + Math.min(20, days * 5)),
      dedupeKey: `ava:lead:${l.id}`,
      needsYou: true,
      proposal: 'Reply to the lead (draft below), then set the lead status.',
      draftMd: [
        hello(l.email, l.name),
        '',
        `Thanks for reaching out about GrowthDialer${l.company ? ` for ${l.company}` : ''}. Happy to help. Would a 15-minute call this week work to see if it fits your team? If you prefer, I can also set up a trial with your first list imported.`,
      ].join('\n'),
      subjectRef: l.id,
    });
  }

  const posts = s.posts ?? [];
  if (s.posts) {
    const newest = posts.map((p) => ms(p.updated)).filter(Number.isFinite).sort((a, b) => b - a)[0];
    const gap = newest != null ? Math.floor((now - newest) / DAY_MS) : null;
    if (gap == null || gap >= RULES.blogGapDays) {
      out.push({
        agent: 'ava',
        kind: 'blog_gap',
        category: 'marketing',
        title: gap == null ? 'No dated blog posts found' : `No new blog post in ${gap} days`,
        detailsMd: `The blog has ${posts.length} post${posts.length === 1 ? '' : 's'}. Search engines and visitors reward a steady cadence: aim for one post every ${RULES.blogGapDays} days or sooner.`,
        evidence: { posts: posts.length, daysSinceLastPost: gap },
        confidence: 70,
        dedupeKey: `ava:blog_gap:${isoWeek(now)}`,
        needsYou: true,
        proposal: 'Pick this week’s post topic and publish it.',
      });
    }

    for (const p of posts.filter((p) => p.issues.length > 0).slice(0, RULES.maxSeoFindings)) {
      out.push({
        agent: 'ava',
        kind: 'seo_issues',
        category: 'marketing',
        title: `/blog/${p.slug}: ${p.issues.length} SEO issue${p.issues.length === 1 ? '' : 's'}`,
        detailsMd: p.issues.map((i) => `- ${i}`).join('\n'),
        evidence: { slug: p.slug, issues: p.issues },
        confidence: 75,
        // A different set of issues is a new finding.
        dedupeKey: `ava:seo:${p.slug}:${[...p.issues].sort().join('|').slice(0, 120)}`,
        needsYou: false,
        proposal: 'Fix the issues in the post source and redeploy.',
      });
    }

    for (const p of posts
      .filter((p) => Number.isFinite(ms(p.updated)) && daysSince(p.updated, now) >= RULES.postStaleDays)
      .slice(0, RULES.maxStaleFindings)) {
      out.push({
        agent: 'ava',
        kind: 'post_stale',
        category: 'marketing',
        title: `/blog/${p.slug} last updated ${Math.floor(daysSince(p.updated, now))} days ago`,
        detailsMd: 'Refresh numbers, screenshots and the date; add a link to a newer post.',
        evidence: { slug: p.slug, updated: p.updated },
        confidence: 55,
        dedupeKey: `ava:stale:${p.slug}:${monthKey(now)}`,
        needsYou: false,
        proposal: 'Refresh the post.',
      });
    }
  }

  return out;
}

// ─── Finn: finance ─────────────────────────────────────────────────────

export function finnRules(s: AgentSnapshot): FindingDraft[] {
  const now = s.now;
  const out: FindingDraft[] = [];
  const m = s.money;

  if (m && m.churnPct != null && m.churnPct > RULES.churnGoalPct) {
    const overLimit = m.churnPct > RULES.churnLimitPct;
    out.push({
      agent: 'finn',
      kind: overLimit ? 'churn_over_limit' : 'churn_over_goal',
      category: 'money',
      title: `MRR churn ${m.churnPct}% (30 d) is ${overLimit ? `over the ${RULES.churnLimitPct}% limit` : `above the ${RULES.churnGoalPct}% goal`}`,
      detailsMd: `${m.cancelledLast30} of ${m.churnBase} paying accounts cancelled in the last 30 days. Goal ≤ ${RULES.churnGoalPct}%, limit ${RULES.churnLimitPct}%.\n\nAsk each cancelled account why (one question, no pitch).`,
      evidence: { churnPct: m.churnPct, cancelledLast30: m.cancelledLast30, churnBase: m.churnBase },
      confidence: overLimit ? 95 : 80,
      dedupeKey: `finn:churn:${monthKey(now)}:${overLimit ? 'limit' : 'goal'}`,
      needsYou: true,
      proposal: 'Review the cancelled accounts this week.',
    });
  }

  for (const a of (s.accounts ?? []).filter((a) => a.failed).slice(0, RULES.maxPerAccount)) {
    out.push({
      agent: 'finn',
      kind: 'failed_payment',
      category: 'money',
      title: `${a.email}: payment failed (${a.plan})`,
      detailsMd: `Subscription is **${a.status ?? 'past due'}**. Access lapses if it is not fixed.`,
      evidence: { userId: a.id, status: a.status, plan: a.plan, periodEnd: a.periodEnd },
      confidence: 90,
      dedupeKey: `finn:failed:${a.id}:${a.status ?? 'failed'}`,
      needsYou: true,
      proposal: 'Send a friendly payment reminder (draft below).',
      draftMd: [
        hello(a.email),
        '',
        'Your last GrowthDialer payment did not go through, probably an expired card. You can update it in the billing portal from Settings → Billing, and your number and data stay exactly as they are.',
      ].join('\n'),
      subjectRef: a.id,
    });
  }

  for (const a of (s.accounts ?? []).filter((a) => a.paying && a.cancelling).slice(0, RULES.maxPerAccount)) {
    out.push({
      agent: 'finn',
      kind: 'cancelling',
      category: 'money',
      title: `${a.email}: set to cancel at period end (${usd(a.mrr)}/mo)`,
      detailsMd: `Paying ${usd(a.mrr)}/month, cancels ${a.periodEnd ? `on ${a.periodEnd.slice(0, 10)}` : 'at the end of the period'}.`,
      evidence: { userId: a.id, mrr: a.mrr, periodEnd: a.periodEnd },
      confidence: 70,
      dedupeKey: `finn:cancelling:${a.id}:${a.periodEnd ? a.periodEnd.slice(0, 10) : 'end'}`,
      needsYou: true,
      proposal: 'Ask why and offer help before the period ends (draft below).',
      draftMd: [hello(a.email), '', 'I saw your plan is set to end. Could you tell me in one line what did not work for you? If it is something I can fix this week, I would like to try.'].join('\n'),
      subjectRef: a.id,
    });
  }

  const dayOfMonth = new Date(now).getUTCDate();
  if (s.expenses && !s.expenses.entered && dayOfMonth >= RULES.expensesDueDay) {
    out.push({
      agent: 'finn',
      kind: 'expenses_missing',
      category: 'money',
      title: `No expenses entered for ${monthKey(now)} yet`,
      detailsMd: 'Profit on the money band stays blank until this month’s costs (hosting, voice, tools, ads) are entered in Management → Expenses.',
      evidence: { month: monthKey(now) },
      confidence: 80,
      dedupeKey: `finn:expenses:${monthKey(now)}`,
      needsYou: true,
      proposal: 'Enter this month’s expenses.',
    });
  }

  if (s.expenses?.entered && m?.expectedThisMonth != null && m.expectedThisMonth - s.expenses.thisMonth < 0) {
    const loss = s.expenses.thisMonth - m.expectedThisMonth;
    out.push({
      agent: 'finn',
      kind: 'negative_profit',
      category: 'money',
      title: `Heading for a ${usd(loss)} loss this month`,
      detailsMd: `Expected revenue ${usd(m.expectedThisMonth)} vs expenses ${usd(s.expenses.thisMonth)}.`,
      evidence: { expected: m.expectedThisMonth, expenses: s.expenses.thisMonth },
      confidence: 75,
      dedupeKey: `finn:loss:${monthKey(now)}`,
      needsYou: false,
      proposal: 'Review the biggest expense lines.',
    });
  }

  if (m && m.revenueLastMonth != null && m.revenueLastMonth > 0 && m.expectedThisMonth != null) {
    const drop = (m.revenueLastMonth - m.expectedThisMonth) / m.revenueLastMonth;
    if (drop >= 0.1) {
      out.push({
        agent: 'finn',
        kind: 'revenue_drop',
        category: 'money',
        title: `Expected revenue down ${Math.round(drop * 100)}% vs last month`,
        detailsMd: `Last month ≈ ${usd(m.revenueLastMonth)}, expected this month ${usd(m.expectedThisMonth)}.`,
        evidence: { revenueLastMonth: m.revenueLastMonth, expectedThisMonth: m.expectedThisMonth },
        confidence: 70,
        dedupeKey: `finn:revenue_drop:${monthKey(now)}`,
        needsYou: false,
        proposal: 'Check cancellations and downgrades.',
      });
    }
  }

  if (s.balanceUsd != null && s.balanceUsd < RULES.balanceAlertUsd) {
    out.push({
      agent: 'finn',
      kind: 'low_balance',
      category: 'money',
      title: `Voice balance low: ${usd(s.balanceUsd)}`,
      detailsMd: `Below the ${usd(RULES.balanceAlertUsd)} alert. When it runs out, every customer's calls fail.`,
      evidence: { balanceUsd: s.balanceUsd },
      confidence: 95,
      dedupeKey: `finn:balance:${dayKey(now)}`,
      needsYou: true,
      proposal: 'Top up the voice account today.',
    });
  }

  return out;
}

// ─── Mark: chief of staff ──────────────────────────────────────────────

/** Mark runs last: overdue reminders plus a brief of what the others found this run. */
export function markRules(s: AgentSnapshot, others: readonly FindingDraft[] = []): FindingDraft[] {
  const now = s.now;
  const out: FindingDraft[] = [];

  for (const r of (s.reminders ?? []).filter((r) => ms(r.dueAt) < now - HOUR_MS).slice(0, RULES.maxPerAccount)) {
    const late = Math.floor((now - ms(r.dueAt)) / HOUR_MS);
    out.push({
      agent: 'mark',
      kind: 'overdue_reminder',
      category: 'day',
      title: `Overdue: ${r.title}`,
      detailsMd: `Due ${late >= 48 ? `${Math.floor(late / 24)} days` : `${late} hours`} ago.`,
      evidence: { reminderId: r.id, dueAt: r.dueAt, link: r.link },
      confidence: 90,
      dedupeKey: `mark:reminder:${r.id}:${r.dueAt.slice(0, 16)}`,
      needsYou: true,
      proposal: 'Do it, snooze it, or drop it.',
      subjectRef: r.link,
    });
  }

  const needs = others.filter((f) => f.needsYou);
  if (others.length > 0) {
    const by = new Map<AgentId, number>();
    for (const f of others) by.set(f.agent, (by.get(f.agent) ?? 0) + 1);
    const top = [...needs].sort((a, b) => b.confidence - a.confidence).slice(0, 5);
    out.push({
      agent: 'mark',
      kind: 'daily_brief',
      category: 'day',
      title: `Daily brief: ${needs.length} item${needs.length === 1 ? '' : 's'} need you`,
      detailsMd: [
        `The team found **${others.length}** open item${others.length === 1 ? '' : 's'} today: ${[...by.entries()].map(([a, n]) => `${a[0].toUpperCase()}${a.slice(1)} ${n}`).join(', ')}.`,
        '',
        top.length ? 'Start with:' : '',
        ...top.map((f, i) => `${i + 1}. ${f.title} (${f.confidence}%)`),
      ]
        .filter((l) => l !== '')
        .join('\n'),
      evidence: { total: others.length, needsYou: needs.length, byAgent: Object.fromEntries(by) },
      confidence: 100,
      dedupeKey: `mark:brief:${dayKey(now)}`,
      needsYou: false,
      proposal: 'Read and mark done.',
    });
  }
  return out;
}

/** All agents in run order; Mark sees the others' drafts. */
export function runAllRules(s: AgentSnapshot): Record<AgentId, FindingDraft[]> {
  const paul = [...paulRules(s), ...siteDoctorRules(s.pages ?? null, s.now)];
  const jake = jakeRules(s);
  const ava = avaRules(s);
  const finn = finnRules(s);
  const mark = markRules(s, [...paul, ...jake, ...ava, ...finn]);
  return { paul, jake, ava, finn, mark };
}

/**
 * Whether every source an agent reads was available in this snapshot. When
 * one failed, the run still stores what it found but does not auto-close
 * older findings (a failed read is not "the problem went away").
 */
export function agentSourcesOk(agent: AgentId, s: AgentSnapshot): boolean {
  switch (agent) {
    case 'paul':
      return s.accounts != null && s.calls.failed24h != null && s.numbersReleasing != null && s.webhookFailures24h != null;
    case 'jake':
      return s.accounts != null;
    case 'ava':
      return s.leads != null && s.posts != null;
    case 'finn':
      return s.money != null && s.accounts != null && s.expenses != null;
    case 'mark':
      return s.reminders != null;
  }
}
