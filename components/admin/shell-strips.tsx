import { requestNow } from '@/lib/admin/guard';
import Link from 'next/link';
import { CalendarClock, CalendarPlus, Bell, ArrowUpRight } from 'lucide-react';
import { getFounderDashboard, getSubscriptions } from '@/lib/admin/load';
import { createServiceClient } from '@/lib/supabase/service';
import { soft } from '@/lib/admin/load';
import { listExpenses, listMarketingLeads, listReminders } from '@/lib/admin/store';
import { weakFunnelSteps } from '@/lib/admin/funnel';
import {
  BALANCE_ALERT_USD,
  CHURN_GOAL_PCT,
  CHURN_TARGET_PCT,
  FUNNEL_STEP_MIN_PCT,
  expectedMonthRevenue,
} from '@/lib/admin/metrics';
import { PRICES } from '@/lib/admin/load';
import { buildPills, sortPills, type PillTone } from '@/lib/admin/pills';
import { actionableReminders, reminderState, relativeTime, effectiveDueAt } from '@/lib/admin/snooze';
import { expensesForMonth, monthKeyUtc, profit } from '@/lib/admin/kpis';
import { num, usd } from '@/lib/admin/format';
import { CompleteReminderButton, SnoozeMenu, pillBtn } from '@/components/admin/reminder-controls';
import { cn } from '@/lib/utils';

const PILL_TONE: Record<PillTone, { wrap: string; dot: string; value: string }> = {
  bad: { wrap: 'border-gd-danger/30 bg-gd-danger-soft hover:border-gd-danger/50', dot: 'bg-gd-danger', value: 'text-gd-danger' },
  warn: { wrap: 'border-gd-warn/30 bg-gd-warn-soft hover:border-gd-warn/50', dot: 'bg-gd-warn', value: 'text-gd-warn' },
  ok: { wrap: 'border-gd-success/20 bg-gd-success-soft hover:border-gd-success/40', dot: 'bg-gd-success', value: 'text-gd-success' },
  unknown: { wrap: 'border-gd-line bg-gd-panel hover:border-gd-line-strong', dot: 'bg-gd-fg-subtle', value: 'text-gd-fg-muted' },
};

async function onlineNow(): Promise<number | null> {
  const db = createServiceClient();
  if (!db) return null;
  const res = await soft(
    db
      .from('agent_presence')
      .select('agent_id', { count: 'exact', head: true })
      .neq('status', 'offline')
      .gte('last_heartbeat_at', new Date(Date.now() - 5 * 60_000).toISOString())
      .abortSignal(AbortSignal.timeout(4_000)),
    4_500,
  );
  return res && !res.error ? (res.count ?? 0) : null;
}

/**
 * The always-visible founder strips under the header: status line, alert
 * pills, revenue band and the agenda (meetings + reminders). Streams in
 * after the page frame (wrapped in Suspense by the layout).
 */
export async function ShellStrips() {
  const now = await requestNow();
  const [data, subs, reminders, expenses, leads, online] = await Promise.all([
    getFounderDashboard(30),
    getSubscriptions(),
    listReminders(false),
    listExpenses(),
    listMarketingLeads(500),
    onlineNow(),
  ]);

  const { money, ops, funnel, usage } = data;
  const balanceUsd = ops.balance && ops.balance.currency.toUpperCase() === 'USD' ? ops.balance.amount : null;

  const openReminders = reminders.ok ? reminders.rows : [];
  const overdue = reminders.ok ? openReminders.filter((r) => reminderState(r, now) === 'overdue').length : null;
  const actionable = actionableReminders(openReminders, now);
  const nextUp = actionable[0] ?? null;
  const upcoming = !nextUp && reminders.ok ? [...openReminders].sort((a, b) => effectiveDueAt(a) - effectiveDueAt(b))[0] : null;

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
    }),
  );

  const expected = subs ? expectedMonthRevenue(subs, PRICES, now) : null;
  const thisMonth = monthKeyUtc(now);
  const monthExpenses = expenses.ok ? expensesForMonth(expenses.rows, thisMonth) : null;
  const hasExpenses = expenses.ok && expenses.rows.some((e) => String(e.month).slice(0, 10) === thisMonth);

  const revenue: { label: string; value: string; hint?: string; href?: string }[] = [
    { label: 'MRR', value: usd(money?.mrr), hint: money ? `${usd(money.arr)} ARR` : undefined, href: '/admin/kpis' },
    { label: 'Expected this month', value: usd(expected), hint: 'MRR minus cancellations ending this month' },
    {
      label: 'Expenses',
      value: hasExpenses ? usd(monthExpenses) : expenses.ok ? 'Add' : '—',
      hint: hasExpenses ? 'this month' : expenses.ok ? 'no expenses entered for this month' : 'run admin migration',
      href: '/admin/management#expenses',
    },
    {
      label: 'Profit',
      value: hasExpenses ? usd(profit(expected, monthExpenses)) : '—',
      hint: hasExpenses ? 'expected − expenses' : 'needs this month’s expenses',
    },
    { label: 'Paid users', value: num(money?.paying), hint: money ? `${num(money.seats)} seats` : undefined, href: '/admin/customers' },
    { label: 'Trials', value: num(money?.trials), hint: 'trialing now', href: '/admin/customers' },
  ];

  return (
    <div className="mx-auto max-w-[1400px] space-y-2.5 px-4 pt-3 lg:px-8">
      {/* Status line */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-gd-fg-subtle">
        <span className="inline-flex items-center gap-1.5">
          <span className={cn('h-1.5 w-1.5 rounded-full', ops.dbConfigured ? 'bg-gd-success' : 'bg-gd-danger')} aria-hidden />
          Database {ops.dbConfigured ? 'ok' : 'key missing'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className={cn('h-1.5 w-1.5 rounded-full', !ops.billingEnabled ? 'bg-gd-fg-subtle' : ops.billingSandbox ? 'bg-gd-warn' : 'bg-gd-success')}
            aria-hidden
          />
          Billing {!ops.billingEnabled ? 'off' : ops.billingSandbox ? 'sandbox' : 'live'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className={cn('h-1.5 w-1.5 rounded-full', balanceUsd == null ? 'bg-gd-fg-subtle' : balanceUsd < BALANCE_ALERT_USD ? 'bg-gd-danger' : 'bg-gd-success')} aria-hidden />
          Voice {ops.balance ? `${ops.balance.amount.toFixed(2)} ${ops.balance.currency}` : ops.balanceConfigured ? 'balance unavailable' : 'key not set'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className={cn('h-1.5 w-1.5 rounded-full', online ? 'bg-gd-success' : 'bg-gd-fg-subtle')} aria-hidden />
          {online == null ? 'Online unknown' : `${online} online`}
        </span>
        <span>{usage.callsToday == null ? '' : `${num(usage.callsToday)} calls today`}</span>
      </div>

      {/* Alert pills */}
      <ul className="flex flex-wrap gap-1.5" aria-label="Health checks">
        {pills.map((p) => {
          const t = PILL_TONE[p.tone];
          return (
            <li key={p.key}>
              <Link
                href={p.href}
                title={p.title}
                className={cn(
                  'inline-flex h-7 items-center gap-2 rounded-full border px-2.5 text-[12px] font-medium text-gd-fg outline-none transition-colors focus-visible:shadow-[var(--gd-ring)]',
                  t.wrap,
                )}
              >
                <span className={cn('h-1.5 w-1.5 rounded-full', t.dot)} aria-hidden />
                {p.label}
                <span className={cn('tabular-nums', t.value)}>{p.value}</span>
              </Link>
            </li>
          );
        })}
      </ul>

      {/* Revenue band */}
      <section
        aria-label="Revenue"
        className="grid grid-cols-2 gap-px overflow-hidden rounded-gd-lg border border-gd-accent-line bg-gd-line sm:grid-cols-3 lg:grid-cols-6"
      >
        {revenue.map((r, i) => {
          const body = (
            <>
              <p className="truncate text-[11.5px] font-medium text-gd-fg-muted">{r.label}</p>
              <p className="mt-1 font-display text-[19px] font-semibold leading-none tracking-[-0.015em] tabular-nums text-gd-fg">{r.value}</p>
              {r.hint && <p className="mt-1 truncate text-[11px] text-gd-fg-subtle">{r.hint}</p>}
            </>
          );
          const cls = cn('block min-w-0 px-4 py-3', 'bg-gd-panel', i === 0 && 'shadow-[inset_3px_0_0_var(--gd-accent)]');
          return r.href ? (
            <Link key={r.label} href={r.href} className={cn(cls, 'outline-none transition-colors hover:bg-gd-hover focus-visible:shadow-[var(--gd-ring)]')}>
              {body}
            </Link>
          ) : (
            <div key={r.label} className={cls}>
              {body}
            </div>
          );
        })}
      </section>

      {/* Agenda: next meeting + reminders */}
      <div className="grid gap-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="flex min-w-0 items-center gap-3 rounded-gd-lg border border-gd-line bg-gd-panel px-3.5 py-2.5">
          <CalendarClock className="h-4 w-4 shrink-0 text-gd-fg-subtle" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-[12.5px] font-medium text-gd-fg">No booking calendar connected</p>
            <p className="truncate text-[11.5px] text-gd-fg-subtle">Connect one to see your next demo call here.</p>
          </div>
          <Link href="/admin/reminders#meetings" className={pillBtn}>
            <CalendarPlus className="h-3.5 w-3.5" aria-hidden />
            Connect
          </Link>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-gd-lg border border-gd-line bg-gd-panel px-3.5 py-2.5">
          <Bell className={cn('h-4 w-4 shrink-0', nextUp ? 'text-gd-warn' : 'text-gd-fg-subtle')} aria-hidden />
          {!reminders.ok ? (
            <p className="min-w-0 flex-1 truncate text-[12.5px] text-gd-fg-subtle">{reminders.message}</p>
          ) : nextUp ? (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-medium text-gd-fg">{nextUp.title}</p>
                <p className="text-[11.5px] text-gd-fg-subtle">
                  {reminderState(nextUp, now) === 'overdue' ? 'Overdue' : 'Due'} {relativeTime(effectiveDueAt(nextUp), now)}
                  {actionable.length > 1 && ` · ${actionable.length - 1} more due`}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <CompleteReminderButton id={nextUp.id} />
                <SnoozeMenu id={nextUp.id} />
                <a href={nextUp.link ?? '/admin/reminders'} className={pillBtn}>
                  View <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </a>
              </div>
            </>
          ) : (
            <p className="min-w-0 flex-1 truncate text-[12.5px] text-gd-fg-subtle">
              Nothing due.
              {upcoming ? ` Next: ${upcoming.title} ${relativeTime(effectiveDueAt(upcoming), now)}.` : ' No open reminders.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export function ShellStripsSkeleton() {
  return (
    <div className="mx-auto max-w-[1400px] space-y-2.5 px-4 pt-3 lg:px-8" aria-busy="true" aria-label="Loading founder strips">
      <div className="h-4 w-80 rounded-gd-sm dash-skeleton" />
      <div className="flex gap-1.5">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="h-7 w-32 rounded-full dash-skeleton" />
        ))}
      </div>
      <div className="h-[74px] rounded-gd-lg dash-skeleton" />
      <div className="h-[52px] rounded-gd-lg dash-skeleton" />
    </div>
  );
}
