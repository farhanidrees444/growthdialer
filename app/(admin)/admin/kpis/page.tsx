import { Activity, CircleDollarSign, Gauge, LineChart, PhoneCall, PhoneOutgoing, Rocket, Sparkles, TrendingDown, Users } from 'lucide-react';
import { SectionCard } from '@/components/ui/section-card';
import { StatTile } from '@/components/ui/stat-tile';
import { StatusBadge } from '@/components/ui/status-badge';
import { AdminPage, Sparkline } from '@/components/admin/ui';
import { requestNow, requireAdminPage } from '@/lib/admin/guard';
import { getAllUsers, getFounderDashboard, getSubscriptions, PRICES } from '@/lib/admin/load';
import { loadDailySeries } from '@/lib/admin/kpi-load';
import { CHURN_GOAL_PCT, CHURN_TARGET_PCT, isFailedPayment, isPaying } from '@/lib/admin/metrics';
import { arpa, churnStatus, perDay, pctOf, ratioSeries, trialToPaid } from '@/lib/admin/kpis';
import { TRIAL_DAYS } from '@/lib/marketing/plan-pricing';
import { num, pct, usd } from '@/lib/admin/format';
import { cn } from '@/lib/utils';

export const metadata = { title: 'KPIs' };

const CHURN_TONE = { goal: 'success', ok: 'warn', over: 'danger', unknown: 'neutral' } as const;
const CHURN_TEXT = { goal: 'At or under goal', ok: 'Under limit, above goal', over: 'Over limit', unknown: 'No base yet' } as const;

export default async function KpisPage() {
  await requireAdminPage();
  const now = await requestNow();
  const [founder, series, usersRes, subs] = await Promise.all([getFounderDashboard(30), loadDailySeries(30), getAllUsers(), getSubscriptions()]);
  const { money, funnel } = founder;

  const paidUsers = new Set((subs ?? []).filter((s) => isPaying(s, PRICES, now) || isFailedPayment(s)).map((s) => s.user_id));
  const t2p = usersRes && subs ? trialToPaid(usersRes.users.map((u) => ({ createdAt: u.created_at, paid: paidUsers.has(u.id) })), now, TRIAL_DAYS, 30) : null;

  const churn = churnStatus(money?.churnPct, CHURN_TARGET_PCT, CHURN_GOAL_PCT);
  const outbound30 = series.outbound?.reduce((a, b) => a + b, 0) ?? null;
  const connected30 = series.connected?.reduce((a, b) => a + b, 0) ?? null;
  const connectRate = pctOf(connected30, outbound30);
  const connectSeries = series.connected && series.outbound ? ratioSeries(series.connected, series.outbound) : null;
  const callsPerDay = series.calls ? perDay(series.calls) : null;
  const firstCall = funnel?.steps.find((s) => s.key === 'first_call');
  const activation = firstCall ? pctOf(firstCall.count, funnel?.signups) : null;

  return (
    <AdminPage
      title="KPIs"
      icon={Gauge}
      description="The numbers that run the business. Daily series cover the last 30 UTC days."
    >
      <section className="space-y-3">
        <h2 className="text-[12px] font-semibold uppercase tracking-wide text-gd-fg-subtle">Revenue</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="MRR" value={usd(money?.mrr)} icon={CircleDollarSign} hint="paying, annual ÷ 12" />
          <StatTile label="ARR" value={usd(money?.arr)} icon={LineChart} hint="MRR × 12" />
          <StatTile label="ARPA" value={usd(arpa(money?.mrr, money?.paying), 2)} icon={Users} hint={`${num(money?.paying)} paying accounts`} />
          <StatTile
            label="New paid (30d)"
            value={num(series.newPaid?.reduce((a, b) => a + b, 0))}
            icon={Sparkles}
            hint="paid subscriptions started"
            footer={series.newPaid ? <Sparkline values={series.newPaid} label="New paid subscriptions per day" /> : undefined}
          />
        </div>
      </section>

      <SectionCard
        title="Churn (30 days)"
        icon={TrendingDown}
        description={`Cancelled in the last 30 days ÷ accounts paying 30 days ago. Goal ≤ ${CHURN_GOAL_PCT}%, hard limit ${CHURN_TARGET_PCT}%.`}
        actions={<StatusBadge tone={CHURN_TONE[churn]}>{CHURN_TEXT[churn]}</StatusBadge>}
      >
        <div className="flex flex-wrap items-end gap-6">
          <p
            className={cn(
              'font-display text-[34px] font-semibold leading-none tabular-nums',
              churn === 'over' ? 'text-gd-danger' : churn === 'ok' ? 'text-gd-warn' : 'text-gd-fg',
            )}
          >
            {pct(money?.churnPct)}
          </p>
          <p className="text-[13px] text-gd-fg-muted">
            {money ? `${money.cancelledLast30} cancelled of ${money.churnBase} paying at the start of the window · ${money.cancelling} set to cancel at period end` : 'Subscription data unavailable.'}
          </p>
        </div>
        {/* Scale 0 → 2× limit, with goal and limit marks. */}
        <div className="relative mt-4 h-2 rounded-full bg-gd-sunken" aria-hidden>
          <div className="absolute inset-y-0 left-0 rounded-l-full bg-gd-success/25" style={{ width: `${(CHURN_GOAL_PCT / (CHURN_TARGET_PCT * 2)) * 100}%` }} />
          {money?.churnPct != null && (
            <div
              className={cn('absolute top-1/2 h-3.5 w-1 -translate-y-1/2 rounded-full', churn === 'over' ? 'bg-gd-danger' : churn === 'ok' ? 'bg-gd-warn' : 'bg-gd-success')}
              style={{ left: `${Math.min(100, (money.churnPct / (CHURN_TARGET_PCT * 2)) * 100)}%` }}
            />
          )}
          <div className="absolute inset-y-[-3px] w-px bg-gd-danger/70" style={{ left: '50%' }} />
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] tabular-nums text-gd-fg-subtle">
          <span>0%</span>
          <span>goal {CHURN_GOAL_PCT}% · limit {CHURN_TARGET_PCT}%</span>
          <span>{CHURN_TARGET_PCT * 2}%</span>
        </div>
      </SectionCard>

      <section className="space-y-3">
        <h2 className="text-[12px] font-semibold uppercase tracking-wide text-gd-fg-subtle">Conversion</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile
            label="Trial → paid"
            value={pct(t2p?.pct)}
            icon={Rocket}
            hint={t2p ? `${t2p.paid} of ${t2p.cohort} signups ${TRIAL_DAYS + 30}–${TRIAL_DAYS} days old` : 'unavailable'}
          />
          <StatTile
            label="Activation (30d)"
            value={pct(activation)}
            icon={Activity}
            hint={firstCall ? `${firstCall.count} of ${funnel?.signups} placed a first call` : 'unavailable'}
          />
          <StatTile label="Trials now" value={num(money?.trials)} icon={Rocket} hint="status trialing" />
          <StatTile
            label="Signups (30d)"
            value={num(series.signups?.reduce((a, b) => a + b, 0))}
            icon={Users}
            hint={series.signups ? `${perDay(series.signups)}/day` : 'unavailable'}
            footer={series.signups ? <Sparkline values={series.signups} label="Signups per day" /> : undefined}
          />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-[12px] font-semibold uppercase tracking-wide text-gd-fg-subtle">Usage</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile
            label="Calls / day (30d)"
            value={callsPerDay == null ? '—' : callsPerDay.toLocaleString('en-US')}
            icon={PhoneCall}
            hint={series.calls ? `${num(series.calls.reduce((a, b) => a + b, 0))} calls total${series.callsCapped ? ' (capped at 50k rows)' : ''}` : 'unavailable'}
            footer={series.calls ? <Sparkline values={series.calls} label="Calls per day" /> : undefined}
          />
          <StatTile
            label="Connect rate (30d)"
            value={pct(connectRate)}
            icon={PhoneOutgoing}
            hint={outbound30 != null ? `${num(connected30)} of ${num(outbound30)} outbound` : 'unavailable'}
            footer={connectSeries ? <Sparkline values={connectSeries} label="Connect rate per day (%)" /> : undefined}
          />
          <StatTile
            label="Outbound (30d)"
            value={num(outbound30)}
            icon={PhoneOutgoing}
            hint="dials placed"
            footer={series.outbound ? <Sparkline values={series.outbound} label="Outbound calls per day" /> : undefined}
          />
          <StatTile
            label="Active dialers (7d)"
            value={num(founder.usage.dialingUsers7d)}
            icon={Users}
            hint={`${num(founder.usage.signedInUsers7d)} signed in`}
          />
        </div>
      </section>

      <p className="text-[12px] leading-relaxed text-gd-fg-subtle">
        Definitions — connected: outbound, not voicemail, answered or with talk time. Trial → paid: accounts whose {TRIAL_DAYS}-day trial ended in
        the last 30 days that are paying now (or past due). Activation: 30-day signups who placed a first outbound call with their own number
        and leads. MRR history and revenue last month need stored payment history (not recorded yet).
      </p>
    </AdminPage>
  );
}
