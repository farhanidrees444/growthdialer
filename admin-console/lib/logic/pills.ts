/**
 * The admin shell's status pills (red / amber / green with a count).
 * Pure logic (no imports) so it is unit tested.
 */

export type PillTone = 'ok' | 'warn' | 'bad' | 'unknown';

export interface StatusPill {
  key: string;
  label: string;
  /** Short value shown on the pill ("2", "3.4%", "$8.20"); "—" when unknown. */
  value: string;
  tone: PillTone;
  href: string;
  title: string;
}

export interface PillInputs {
  churnPct: number | null;
  churnLimitPct: number;
  churnGoalPct: number;
  failedPayments: number | null;
  balanceUsd: number | null;
  balanceAlertUsd: number;
  weakFunnelSteps: number | null;
  numbersReleasingSoon: number | null;
  overdueReminders: number | null;
  newLeads: number | null;
  atRiskAccounts?: number | null;
  /** Optional product-health pills: omitted (not shown) when undefined. */
  stalledSequences?: number | null;
  webhookErrors24h?: number | null;
  /** Outbound text messages failed in the last 7 days, % of sent (one decimal). */
  smsFailurePct?: number | null;
  failedCalls24h?: number | null;
  /** AI Team suggestions waiting for a decision. */
  agentSuggestions?: number | null;
}

/** Messaging failure-rate thresholds (%). */
export const SMS_FAIL_WARN_PCT = 3;
export const SMS_FAIL_BAD_PCT = 8;

function countTone(n: number | null, badAt = 1): PillTone {
  if (n == null) return 'unknown';
  return n >= badAt ? 'bad' : 'ok';
}

export function buildPills(i: PillInputs): StatusPill[] {
  const churnTone: PillTone =
    i.churnPct == null ? 'unknown' : i.churnPct > i.churnLimitPct ? 'bad' : i.churnPct > i.churnGoalPct ? 'warn' : 'ok';
  const balanceTone: PillTone =
    i.balanceUsd == null ? 'unknown' : i.balanceUsd < i.balanceAlertUsd ? 'bad' : i.balanceUsd < i.balanceAlertUsd * 3 ? 'warn' : 'ok';

  const pills: StatusPill[] = [
    {
      key: 'churn',
      label: 'MRR churn 30d',
      value: i.churnPct == null ? '—' : `${i.churnPct}%`,
      tone: churnTone,
      href: '/kpis',
      title: `Goal ≤ ${i.churnGoalPct}%, limit ${i.churnLimitPct}%`,
    },
    {
      key: 'failed',
      label: 'Failed payments',
      value: i.failedPayments == null ? '—' : String(i.failedPayments),
      tone: countTone(i.failedPayments),
      href: '/overview#money',
      title: 'Subscriptions past due or unpaid',
    },
    {
      key: 'balance',
      label: 'Voice balance',
      value: i.balanceUsd == null ? '—' : `$${i.balanceUsd.toFixed(0)}`,
      tone: balanceTone,
      href: '/overview#ops',
      title: `Alert below $${i.balanceAlertUsd}`,
    },
    {
      key: 'funnel',
      label: 'Weak funnel steps',
      value: i.weakFunnelSteps == null ? '—' : String(i.weakFunnelSteps),
      tone: i.weakFunnelSteps == null ? 'unknown' : i.weakFunnelSteps > 0 ? 'warn' : 'ok',
      href: '/marketing#funnel',
      title: 'Activation steps converting under 20% (30-day signups)',
    },
    {
      key: 'numbers',
      label: 'Numbers releasing',
      value: i.numbersReleasingSoon == null ? '—' : String(i.numbersReleasingSoon),
      tone: i.numbersReleasingSoon == null ? 'unknown' : i.numbersReleasingSoon > 0 ? 'warn' : 'ok',
      href: '/overview#usage',
      title: 'Lines released within 3 days (owner has no plan)',
    },
  ];

  if (i.atRiskAccounts !== undefined) {
    pills.push({
      key: 'at-risk',
      label: 'At-risk accounts',
      value: i.atRiskAccounts == null ? '—' : String(i.atRiskAccounts),
      tone: i.atRiskAccounts == null ? 'unknown' : i.atRiskAccounts > 0 ? 'warn' : 'ok',
      href: '/customers?health=at_risk',
      title: 'Paying or trialing, no call in 7 days',
    });
  }

  if (i.smsFailurePct !== undefined) {
    const v = i.smsFailurePct;
    pills.push({
      key: 'sms-fail',
      label: 'Message failure rate',
      value: v == null ? '—' : `${v}%`,
      tone: v == null ? 'unknown' : v >= SMS_FAIL_BAD_PCT ? 'bad' : v >= SMS_FAIL_WARN_PCT ? 'warn' : 'ok',
      href: '/kpis',
      title: `Outbound texts failed in the last 7 days (warn ${SMS_FAIL_WARN_PCT}%, bad ${SMS_FAIL_BAD_PCT}%)`,
    });
  }
  if (i.stalledSequences !== undefined) {
    pills.push({
      key: 'sequences',
      label: 'Stalled sequences',
      value: i.stalledSequences == null ? '—' : String(i.stalledSequences),
      tone: i.stalledSequences == null ? 'unknown' : i.stalledSequences > 0 ? 'warn' : 'ok',
      href: '/team/paul',
      title: 'Active sequence steps overdue by more than 24 hours',
    });
  }
  if (i.failedCalls24h !== undefined) {
    pills.push({
      key: 'failed-calls',
      label: 'Failed calls 24h',
      value: i.failedCalls24h == null ? '—' : String(i.failedCalls24h),
      tone: i.failedCalls24h == null ? 'unknown' : i.failedCalls24h >= 5 ? 'bad' : i.failedCalls24h > 0 ? 'warn' : 'ok',
      href: '/team/paul',
      title: 'Calls with status failed in the last 24 hours',
    });
  }
  if (i.webhookErrors24h !== undefined) {
    pills.push({
      key: 'webhooks',
      label: 'Webhook errors 24h',
      value: i.webhookErrors24h == null ? '—' : String(i.webhookErrors24h),
      tone: countTone(i.webhookErrors24h),
      href: '/team/paul',
      title: 'Voice / SMS webhook events that failed to process',
    });
  }
  if (i.agentSuggestions !== undefined) {
    pills.push({
      key: 'agents',
      label: 'AI team waiting',
      value: i.agentSuggestions == null ? '—' : String(i.agentSuggestions),
      tone: i.agentSuggestions == null ? 'unknown' : i.agentSuggestions > 0 ? 'warn' : 'ok',
      href: '/decide',
      title: 'Agent suggestions waiting for your decision',
    });
  }

  pills.push(
    {
      key: 'leads',
      label: 'New website leads',
      value: i.newLeads == null ? '—' : String(i.newLeads),
      tone: i.newLeads == null ? 'unknown' : i.newLeads > 0 ? 'warn' : 'ok',
      href: '/acquisition#leads',
      title: 'Leads still in status "new"',
    },
    {
      key: 'reminders',
      label: 'Overdue reminders',
      value: i.overdueReminders == null ? '—' : String(i.overdueReminders),
      tone: countTone(i.overdueReminders),
      href: '/reminders',
      title: 'Reminders past due and not snoozed',
    },
  );
  return pills;
}

/** Bad first, then warn, then ok, then unknown; stable within a tone. */
export function sortPills(pills: readonly StatusPill[]): StatusPill[] {
  const rank: Record<PillTone, number> = { bad: 0, warn: 1, ok: 2, unknown: 3 };
  return pills
    .map((p, i) => ({ p, i }))
    .sort((a, b) => rank[a.p.tone] - rank[b.p.tone] || a.i - b.i)
    .map((x) => x.p);
}
