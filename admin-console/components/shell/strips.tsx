import Link from 'next/link';
import { ArrowUpRight, Bell, CalendarClock, GitCommitHorizontal } from 'lucide-react';
import { requestNow } from '@/lib/now';
import { getFounderDashboard, getSubscriptions, PRICES } from '@/lib/data/load';
import { listExpenses, listMarketingLeads, listReminders } from '@/lib/data/store';
import { getDeployments, type Deployment } from '@/lib/data/vercel';
import { loadAccounts } from '@/lib/data/customers';
import { weakFunnelSteps } from '@/lib/logic/funnel';
import { BALANCE_ALERT_USD, CHURN_GOAL_PCT, CHURN_TARGET_PCT, FUNNEL_STEP_MIN_PCT, expectedMonthRevenue } from '@/lib/logic/metrics';
import { buildPills, sortPills, type PillTone } from '@/lib/logic/pills';
import { actionableReminders, effectiveDueAt, reminderState, relativeTime } from '@/lib/logic/snooze';
import { expensesForMonth, monthKeyUtc, profit } from '@/lib/logic/kpis';
import { num, usd } from '@/lib/logic/format';
import { cn } from '@/lib/cn';
import { Dot, type Tone } from '@/components/ui';
import { AddReminderButton, CompleteReminderButton, SnoozeMenu } from '@/components/reminders';

const PILL: Record<PillTone, { wrap: string; tone: Tone; value: string }> = {
  bad: { wrap: 'border-bad/30 bg-bad-soft hover:border-bad/55', tone: 'bad', value: 'text-bad' },
  warn: { wrap: 'border-warn/25 bg-warn-soft hover:border-warn/50', tone: 'warn', value: 'text-warn' },
  ok: { wrap: 'border-ok/20 bg-ok-soft hover:border-ok/40', tone: 'ok', value: 'text-ok' },
  unknown: { wrap: 'border-line bg-panel hover:border-line-strong', tone: 'neutral', value: 'text-muted' },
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
 * The always-visible founder strips under the top bar: deploy + system status,
 * alert pills, revenue band, and the agenda (quick actions + reminders bar).
 * Streams in after the frame (Suspense in the layout).
 */
export async function ShellStrips() {
  const now = await requestNow();
  const [data, subs, reminders, expenses, leads, deploys, accounts] = await Promise.all([
    getFounderDashboard(30),
    getSubscriptions(),
    listReminders(false),
    listExpenses(),
    listMarketingLeads(500),
    getDeployments(30),
    loadAccounts(),
  ]);

  const { money, ops, funnel, usage } = data;
  const balanceUsd = ops.balance && ops.balance.currency.toUpperCase() === 'USD' ? ops.balance.amount : null;
  const open = reminders.ok ? reminders.rows : [];
  const overdue = reminders.ok ? open.filter((r) => reminderState(r, now) === 'overdue').length : null;
  const actionable = actionableReminders(open, now);
  const nextUp = actionable[0] ?? null;
  const upcoming = !nextUp && reminders.ok ? [...open].sort((a, b) => effectiveDueAt(a) - effectiveDueAt(b))[0] : null;
  const dueToday = reminders.ok
    ? open.filter((r) => {
        const s = reminderState(r, now);
        return s === 'due' || s === 'overdue';
      }).length
    : null;

  const pills = sortPills(
    buildPills({
      churnPct: money?.churnPct ?? null,
      churnLimitPct: CHURN_TARGET_PCT,
      churnGoalPct: CHURN_GOAL_PCT,
      failedPayments: money ? data.failedPayments.length : null,
      balanceUsd,
      balanceAlertUsd: BALANCE_ALERT_USD,
      weakFunnelSteps: funnel ? weakFunnelSteps(funnel, FUNNEL_STEP_MIN_PCT).length : null,
      numbersReleasingSoon: usage.numbersReleasingSoon,
      overdueReminders: overdue,
      newLeads: leads.ok ? leads.rows.filter((l) => (l.status ?? 'new') === 'new').length : null,
      atRiskAccounts: accounts.rows ? accounts.rows.filter((a) => a.health.level === 'at_risk').length : null,
    }),
  );

  const expected = subs ? expectedMonthRevenue(subs, PRICES, now) : null;
  const thisMonth = monthKeyUtc(now);
  const monthExpenses = expenses.ok ? expensesForMonth(expenses.rows, thisMonth) : null;
  const hasExpenses = expenses.ok && expenses.rows.some((e) => String(e.month).slice(0, 10) === thisMonth);

  const revenue: { label: string; value: string; hint?: string; href?: string; tone?: Tone }[] = [
    { label: 'MRR', value: usd(money?.mrr), hint: money ? `${usd(money.arr)} ARR` : 'subscriptions unavailable', href: '/kpis' },
    { label: 'Expected this month', value: usd(expected), hint: 'MRR minus cancellations ending' },
    {
      label: 'Profit',
      value: hasExpenses ? usd(profit(expected, monthExpenses)) : '—',
      hint: hasExpenses ? `after ${usd(monthExpenses)} expenses` : 'add this month’s expenses',
      href: '/management#expenses',
    },
    { label: 'Paying', value: num(money?.paying), hint: money ? `${num(money.seats)} seats · ${num(money.trials)} trials` : undefined, href: '/customers' },
    { label: 'New paid', value: num(money?.newPaidThisMonth), hint: 'this month', href: '/kpis' },
    {
      label: 'Churn 30d',
      value: money?.churnPct == null ? '—' : `${money.churnPct}%`,
      hint: `goal ≤ ${CHURN_GOAL_PCT}% · limit ${CHURN_TARGET_PCT}%`,
      href: '/kpis#churn',
      tone: money?.churnPct == null ? undefined : money.churnPct > CHURN_TARGET_PCT ? 'bad' : money.churnPct > CHURN_GOAL_PCT ? 'warn' : 'ok',
    },
  ];

  const deployRows = deploys.ok ? deploys.rows : [];
  const prod = deployRows.find((d) => d.target === 'production') ?? null;
  const preview = deployRows.find((d) => d.target === 'preview') ?? null;
  const building = deployRows.filter((d) => ['BUILDING', 'QUEUED', 'INITIALIZING'].includes(d.state)).length;

  return (
    <div className="space-y-2.5 border-b border-line bg-sunken/60 px-4 py-3 lg:px-6">
      {/* Status strip: deploys + systems */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] text-subtle">
        {deploys.ok ? (
          <>
            <DeployChip label="Production" d={prod} now={now} />
            <DeployChip label="Preview" d={preview} now={now} />
            {building > 0 && <span className="text-warn">{building} building</span>}
          </>
        ) : (
          <Link href="/updates" className="inline-flex items-center gap-1.5 hover:text-muted">
            <Dot tone="neutral" />
            Deploys {deploys.reason === 'not_configured' ? 'not connected' : 'unavailable'}
          </Link>
        )}
        <span aria-hidden className="hidden h-3 w-px bg-line-strong sm:block" />
        <span className="inline-flex items-center gap-1.5">
          <Dot tone={!ops.dbConfigured ? 'bad' : subs ? 'ok' : 'warn'} />
          Database {!ops.dbConfigured ? 'not connected' : subs ? 'ok' : 'read failed'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Dot tone={ops.billingSandbox ? 'warn' : 'ok'} />
          Billing {ops.billingSandbox ? 'sandbox' : 'live'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Dot tone={balanceUsd == null ? 'neutral' : balanceUsd < BALANCE_ALERT_USD ? 'bad' : 'ok'} />
          Voice {ops.balance ? `${ops.balance.amount.toFixed(2)} ${ops.balance.currency}` : ops.balanceConfigured ? 'unavailable' : 'not connected'}
        </span>
        {usage.callsToday != null && <span className="tnum">{num(usage.callsToday)} calls today</span>}
        {data.totalUsers != null && <span className="tnum">{num(data.totalUsers)} users</span>}
      </div>

      {/* Alert pills */}
      <ul className="flex flex-wrap gap-1.5" aria-label="Health checks">
        {pills.map((p) => {
          const t = PILL[p.tone];
          return (
            <li key={p.key}>
              <Link
                href={p.href}
                title={p.title}
                className={cn('inline-flex h-7 items-center gap-2 rounded-full border px-2.5 text-[12px] font-medium text-fg transition-colors', t.wrap)}
              >
                <Dot tone={t.tone} />
                {p.label}
                <span className={cn('font-mono text-[11.5px] tnum', t.value)}>{p.value}</span>
              </Link>
            </li>
          );
        })}
      </ul>

      {/* Revenue band */}
      <section
        aria-label="Revenue"
        className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3 xl:grid-cols-6"
      >
        {revenue.map((r, i) => {
          const body = (
            <>
              <p className="flex items-center gap-1.5 truncate text-[11px] font-medium text-muted">
                {r.tone && <Dot tone={r.tone} />}
                {r.label}
              </p>
              <p className="mt-1 font-display text-[20px] font-semibold leading-none tracking-[-0.02em] text-fg tnum">{r.value}</p>
              {r.hint && <p className="mt-1 truncate text-[11px] text-subtle">{r.hint}</p>}
            </>
          );
          const cls = cn(
            'relative block min-w-0 bg-panel px-4 py-3',
            i === 0 && 'bg-[linear-gradient(135deg,rgb(106_90_240/0.16),transparent_60%)]',
          );
          return r.href ? (
            <Link key={r.label} href={r.href} className={cn(cls, 'transition-colors hover:bg-raised')}>
              {body}
            </Link>
          ) : (
            <div key={r.label} className={cls}>
              {body}
            </div>
          );
        })}
      </section>

      {/* Agenda: today + quick actions, and the reminders bar */}
      <div className="grid gap-2 xl:grid-cols-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg border border-line bg-panel px-3 py-2">
          <CalendarClock className="h-4 w-4 shrink-0 text-subtle" aria-hidden />
          <p className="mr-auto text-[12.5px] text-muted">
            <span className="font-medium text-fg">Today</span>
            {dueToday != null && <> · {dueToday === 0 ? 'nothing due' : `${dueToday} due`}</>}
            {leads.ok && <> · {leads.rows.filter((l) => (l.status ?? 'new') === 'new').length} new leads</>}
          </p>
          <AddReminderButton compact label="Add reminder" />
          <Link href="/knowledge/new" className="inline-flex h-7 items-center rounded-md border border-line bg-raised px-2.5 text-[12px] font-medium text-fg hover:border-line-strong">
            New doc
          </Link>
          <Link href="/acquisition#leads" className="inline-flex h-7 items-center rounded-md border border-line bg-raised px-2.5 text-[12px] font-medium text-fg hover:border-line-strong">
            Leads inbox
          </Link>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-line bg-panel px-3 py-2">
          <Bell className={cn('h-4 w-4 shrink-0', nextUp ? 'text-warn' : 'text-subtle')} aria-hidden />
          {!reminders.ok ? (
            <p className="min-w-0 flex-1 truncate text-[12.5px] text-subtle">{reminders.message}</p>
          ) : nextUp ? (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-medium text-fg">{nextUp.title}</p>
                <p className="text-[11.5px] text-subtle">
                  <span className={reminderState(nextUp, now) === 'overdue' ? 'text-bad' : 'text-warn'}>
                    {reminderState(nextUp, now) === 'overdue' ? 'Overdue' : 'Due'} {relativeTime(effectiveDueAt(nextUp), now)}
                  </span>
                  {actionable.length > 1 && ` · ${actionable.length - 1} more due`}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <CompleteReminderButton id={nextUp.id} />
                <SnoozeMenu id={nextUp.id} />
                <Link
                  href={nextUp.link && nextUp.link.startsWith('/') ? nextUp.link : '/reminders'}
                  className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-muted hover:bg-hover hover:text-fg"
                >
                  View <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </div>
            </>
          ) : (
            <p className="min-w-0 flex-1 truncate text-[12.5px] text-subtle">
              Nothing due.
              {upcoming ? ` Next: ${upcoming.title} ${relativeTime(effectiveDueAt(upcoming), now)}.` : ' No open reminders.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function DeployChip({ label, d, now }: { label: string; d: Deployment | null; now: number }) {
  if (!d) {
    return (
      <span className="inline-flex items-center gap-1.5">
        <Dot tone="neutral" /> {label} —
      </span>
    );
  }
  return (
    <Link href="/updates" title={d.message ?? undefined} className="inline-flex min-w-0 max-w-[26rem] items-center gap-1.5 hover:text-muted">
      <Dot tone={DEPLOY_TONE[d.state]} className={d.state === 'BUILDING' ? 'animate-pulse' : undefined} />
      <span className="text-muted">{label}</span>
      <span className={cn('font-medium', d.state === 'ERROR' ? 'text-bad' : d.state === 'READY' ? 'text-ok' : 'text-warn')}>
        {DEPLOY_LABEL[d.state]}
      </span>
      <span className="font-mono text-[10.5px]">{relativeTime(d.createdAt, now)}</span>
      {d.message && (
        <span className="hidden min-w-0 items-center gap-1 truncate md:inline-flex">
          <GitCommitHorizontal className="h-3 w-3 shrink-0" aria-hidden />
          <span className="truncate">{d.message}</span>
        </span>
      )}
    </Link>
  );
}

export function ShellStripsSkeleton() {
  return (
    <div className="space-y-2.5 border-b border-line bg-sunken/60 px-4 py-3 lg:px-6" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-4 w-96 max-w-full rounded-sm" />
      <div className="flex flex-wrap gap-1.5">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="skeleton h-7 w-32 rounded-full" />
        ))}
      </div>
      <div className="skeleton h-[70px] rounded-lg" />
      <div className="skeleton h-[46px] rounded-lg" />
    </div>
  );
}
