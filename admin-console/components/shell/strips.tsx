import Link from 'next/link';
import { GitCommitHorizontal } from 'lucide-react';
import { requestNow } from '@/lib/now';
import { getFounderDashboard, getSubscriptions, PRICES } from '@/lib/data/load';
import { listExpenses, listMarketingLeads, listReminders } from '@/lib/data/store';
import { getDeployments, getSideProjectDeploys, type Deployment, type DeploymentsResult } from '@/lib/data/vercel';
import { loadAccounts } from '@/lib/data/customers';
import { getOpsHealth, smsFailurePct } from '@/lib/data/ops';
import { countWaiting, listRuns } from '@/lib/data/agents';
import { schedulerOnline } from '@/lib/logic/agents';
import {
  BALANCE_ALERT_USD,
  CHURN_GOAL_PCT,
  CHURN_TARGET_PCT,
  expectedMonthRevenue,
  previousMonthUtc,
  revenueForMonth,
} from '@/lib/logic/metrics';
import { buildPills, sortPills, type PillTone } from '@/lib/logic/pills';
import { actionableReminders, effectiveDueAt, reminderState, relativeTime } from '@/lib/logic/snooze';
import { expensesForMonth, monthKeyUtc, profit } from '@/lib/logic/kpis';
import { num, usd } from '@/lib/logic/format';
import { cn } from '@/lib/cn';
import { Dot, type Tone } from '@/components/ui';
import { AddReminderButton } from '@/components/reminders';
import { NextUpBar } from '@/components/shell/next-up';

const PILL: Record<PillTone, { wrap: string; value: string }> = {
  bad: { wrap: 'border-bad bg-bad text-white hover:bg-[#b91c1c]', value: 'text-white' },
  warn: { wrap: 'border-warn/40 bg-warn-soft text-[#92400e] hover:border-warn', value: 'text-[#92400e]' },
  ok: { wrap: 'border-ok/35 bg-ok-soft text-[#166534] hover:border-ok', value: 'text-[#166534]' },
  unknown: { wrap: 'border-line bg-panel text-subtle hover:border-line-strong', value: 'text-subtle' },
};

export const DEPLOY_TONE: Record<Deployment['state'], Tone> = {
  READY: 'ok',
  ERROR: 'bad',
  BUILDING: 'warn',
  QUEUED: 'warn',
  INITIALIZING: 'warn',
  CANCELED: 'neutral',
  UNKNOWN: 'neutral',
};

export const DEPLOY_LABEL: Record<Deployment['state'], string> = {
  READY: 'Ready',
  ERROR: 'Failed',
  BUILDING: 'Building',
  QUEUED: 'Queued',
  INITIALIZING: 'Starting',
  CANCELED: 'Canceled',
  UNKNOWN: 'Unknown',
};

/**
 * The founder strips above the black header, top to bottom:
 *  1. status strip: who is online, the agents' scheduler, deploys per project
 *  2. alert pills (red = problem, green = ok)
 *  3. the blue money band
 *  4. the red next-meeting / reminder bar (slim empty state without one)
 * Streams in after the frame (Suspense in the layout).
 */
export async function ShellStrips() {
  const now = await requestNow();
  const [data, subs, reminders, expenses, leads, deploys, side, accounts, ops, runs, waiting] = await Promise.all([
    getFounderDashboard(30),
    getSubscriptions(),
    listReminders(false),
    listExpenses(),
    listMarketingLeads(500),
    getDeployments(30),
    getSideProjectDeploys(),
    loadAccounts(),
    getOpsHealth(),
    listRuns(undefined, 2),
    countWaiting(),
  ]);

  const { money, ops: sys, usage } = data;
  const balanceUsd = sys.balance && sys.balance.currency.toUpperCase() === 'USD' ? sys.balance.amount : null;
  const open = reminders.ok ? reminders.rows : [];
  const overdue = reminders.ok ? open.filter((r) => reminderState(r, now) === 'overdue').length : null;
  const actionable = actionableReminders(open, now);
  const nextUp = actionable[0] ?? (reminders.ok ? [...open].sort((a, b) => effectiveDueAt(a) - effectiveDueAt(b))[0] : undefined) ?? null;

  const sms = smsFailurePct(ops.sms7d);
  const pills = sortPills(
    buildPills({
      churnPct: money?.churnPct ?? null,
      churnLimitPct: CHURN_TARGET_PCT,
      churnGoalPct: CHURN_GOAL_PCT,
      failedPayments: money ? data.failedPayments.length : null,
      balanceUsd,
      balanceAlertUsd: BALANCE_ALERT_USD,
      weakFunnelSteps: null,
      numbersReleasingSoon: usage.numbersReleasingSoon,
      overdueReminders: overdue,
      newLeads: leads.ok ? leads.rows.filter((l) => (l.status ?? 'new') === 'new').length : null,
      atRiskAccounts: accounts.rows ? accounts.rows.filter((a) => a.health.level === 'at_risk').length : null,
      // Shown only when their source exists (undefined hides the pill).
      smsFailurePct: sms ?? undefined,
      stalledSequences: ops.stalledSequences ?? undefined,
      failedCalls24h: ops.failedCalls24h ?? undefined,
      webhookErrors24h: ops.webhookFailures24h ? ops.webhookFailures24h.count : undefined,
      agentSuggestions: waiting ?? undefined,
    }).filter((p) => p.key !== 'funnel' && p.tone !== 'unknown'),
  );

  // Money band.
  const prev = previousMonthUtc(now);
  const lastMonth = subs ? revenueForMonth(subs, PRICES, prev.start, prev.end) : null;
  const expected = subs ? expectedMonthRevenue(subs, PRICES, now) : null;
  const thisMonth = monthKeyUtc(now);
  const monthExpenses = expenses.ok ? expensesForMonth(expenses.rows, thisMonth) : null;
  const hasExpenses = expenses.ok && expenses.rows.some((e) => String(e.month).slice(0, 10) === thisMonth);
  const band: { label: string; value: string; hint: string; href?: string }[] = [
    { label: 'Revenue last month', value: usd(lastMonth), hint: 'estimate from subscriptions', href: '/kpis' },
    { label: 'Expected this month', value: usd(expected), hint: money ? `MRR ${usd(money.mrr)}` : 'subscriptions unavailable', href: '/kpis' },
    { label: 'Expenses', value: hasExpenses ? usd(monthExpenses) : '—', hint: hasExpenses ? 'this month' : 'not entered yet', href: '/management#expenses' },
    {
      label: 'Profit',
      value: hasExpenses ? usd(profit(expected, monthExpenses)) : '—',
      hint: hasExpenses ? 'expected − expenses' : 'needs this month’s expenses',
      href: '/management#expenses',
    },
    {
      label: 'Paid users',
      value: num(money?.paying),
      hint: money ? `${num(money.seats)} seats · ${num(money.trials)} trials` : '—',
      href: '/customers?scope=all&segment=paying',
    },
  ];

  // Status strip.
  const prod = deploys.ok ? (deploys.rows.find((d) => d.target === 'production') ?? null) : null;
  const agentsOnline = runs.ok ? schedulerOnline(runs.rows, now) : null;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line bg-panel px-4 py-1.5 text-[11.5px] text-subtle lg:px-6">
        {ops.online != null && (
          <span className="inline-flex items-center gap-1.5">
            <Dot tone={ops.online > 0 ? 'ok' : 'neutral'} className={ops.online > 0 ? 'animate-pulse' : undefined} />
            <span className="font-semibold text-fg tnum">{num(ops.online)}</span> online
          </span>
        )}
        <Link href="/team" className="inline-flex items-center gap-1.5 hover:text-fg">
          <Dot tone={agentsOnline == null ? 'neutral' : agentsOnline ? 'ok' : 'bad'} />
          AI team agent:{' '}
          <span className={cn('font-medium', agentsOnline ? 'text-ok' : agentsOnline === false ? 'text-bad' : 'text-subtle')}>
            {agentsOnline == null ? 'not set up' : agentsOnline ? 'online' : 'offline'}
          </span>
        </Link>
        <DeployChip label="App" result={deploys} d={prod} now={now} />
        {side.map((p) => (
          <DeployChip
            key={p.label}
            label={p.label}
            result={p.result}
            d={p.result.ok ? (p.result.rows.find((d) => d.target === 'production') ?? null) : null}
            now={now}
          />
        ))}
        <span className="ml-auto inline-flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <Dot tone={sys.billingSandbox ? 'warn' : 'ok'} />
            Billing {sys.billingSandbox ? 'sandbox' : 'live'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Dot tone={!sys.dbConfigured ? 'bad' : subs ? 'ok' : 'warn'} />
            DB {!sys.dbConfigured ? 'not connected' : subs ? 'ok' : 'read failed'}
          </span>
          {usage.callsToday != null && <span className="tnum">{num(usage.callsToday)} calls today</span>}
        </span>
      </div>

      {pills.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 border-b border-line bg-canvas px-4 py-2 lg:px-6" aria-label="Alerts">
          {pills.map((p) => {
            const t = PILL[p.tone];
            return (
              <li key={p.key}>
                <Link
                  href={p.href}
                  title={p.title}
                  className={cn('inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-medium transition-colors', t.wrap)}
                >
                  {p.label}
                  <span className={cn('font-semibold tnum', t.value)}>{p.value}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <section aria-label="Money" className="grid grid-cols-2 bg-accent text-white sm:grid-cols-3 lg:grid-cols-5">
        {band.map((b) => {
          const body = (
            <>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-white/75">{b.label}</p>
              <p className="mt-0.5 text-[20px] font-semibold leading-tight tracking-[-0.01em] tnum">{b.value}</p>
              <p className="truncate text-[11px] text-white/70">{b.hint}</p>
            </>
          );
          const cls = 'block min-w-0 border-r border-white/15 px-4 py-2 last:border-r-0 lg:px-6';
          return b.href ? (
            <Link key={b.label} href={b.href} className={cn(cls, 'transition-colors hover:bg-white/10')}>
              {body}
            </Link>
          ) : (
            <div key={b.label} className={cls}>
              {body}
            </div>
          );
        })}
      </section>

      {nextUp ? (
        <NextUpBar
          r={{
            id: nextUp.id,
            title: nextUp.title,
            dueAt: nextUp.due_at,
            link: nextUp.link,
            notes: nextUp.notes,
            overdue: reminderState(nextUp, now) === 'overdue',
            when: `${reminderState(nextUp, now) === 'overdue' ? 'Was due' : 'Due'} ${relativeTime(effectiveDueAt(nextUp), now)}`,
            more: Math.max(0, actionable.length - 1),
          }}
        />
      ) : (
        <div className="flex items-center gap-3 border-b border-line bg-panel px-4 py-1.5 text-[12px] text-subtle lg:px-6">
          <span>{reminders.ok ? 'No meetings or reminders coming up.' : reminders.message}</span>
          {reminders.ok && <AddReminderButton compact label="Add one" className="!h-6 !px-2 !text-[11.5px]" />}
        </div>
      )}
    </div>
  );
}

function DeployChip({ label, result, d, now }: { label: string; result: DeploymentsResult; d: Deployment | null; now: number }) {
  if (!result.ok) {
    return (
      <Link href="/updates" className="inline-flex items-center gap-1.5 hover:text-fg">
        <Dot tone="neutral" /> {label}: {result.reason === 'not_configured' ? 'not connected' : 'unavailable'}
      </Link>
    );
  }
  if (!d) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <Dot tone="neutral" /> {label}: no production deploy
      </span>
    );
  }
  return (
    <Link href="/updates" title={d.message ?? undefined} className="inline-flex min-w-0 max-w-[24rem] items-center gap-1.5 hover:text-fg">
      <Dot tone={DEPLOY_TONE[d.state]} className={d.state === 'BUILDING' ? 'animate-pulse' : undefined} />
      <span className="text-muted">{label}</span>
      <span className={cn('font-medium', d.state === 'ERROR' ? 'text-bad' : d.state === 'READY' ? 'text-ok' : 'text-warn')}>{DEPLOY_LABEL[d.state]}</span>
      {d.sha && (
        <span className="inline-flex items-center gap-0.5 font-mono text-[10.5px]">
          <GitCommitHorizontal className="h-3 w-3" aria-hidden />
          {d.sha}
        </span>
      )}
      <span className="tnum">{relativeTime(d.createdAt, now)}</span>
    </Link>
  );
}

export function ShellStripsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="border-b border-line bg-panel px-4 py-1.5 lg:px-6">
        <div className="skeleton h-4 w-[28rem] max-w-full rounded-sm" />
      </div>
      <div className="flex flex-wrap gap-1.5 border-b border-line px-4 py-2 lg:px-6">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="skeleton h-6 w-32 rounded-full" />
        ))}
      </div>
      <div className="h-[62px] bg-accent/90" />
      <div className="h-[34px] border-b border-line bg-panel" />
    </div>
  );
}

