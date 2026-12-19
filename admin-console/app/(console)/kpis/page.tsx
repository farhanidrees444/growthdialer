import type { Metadata } from 'next';
import { requireSession } from '@/lib/auth/session';
import { requestNow } from '@/lib/now';
import { getAllUsers, getFounderDashboard, getSubscriptions, PRICES } from '@/lib/data/load';
import { loadDailySeries } from '@/lib/data/kpi-load';
import { TRIAL_DAYS } from '@/lib/data/repo';
import { arpa, churnStatus, dayLabels, perDay, pctOf, ratioSeries, trialToPaid } from '@/lib/logic/kpis';
import { CHURN_GOAL_PCT, CHURN_TARGET_PCT, isFailedPayment, isPaying } from '@/lib/logic/metrics';
import { num, pct, usd } from '@/lib/logic/format';
import { BarSeries, Badge, Meter, PageHeader, Panel, Sparkline, Stat, type Tone } from '@/components/ui';

export const metadata: Metadata = { title: 'KPIs' };

const CHURN_TONE: Record<ReturnType<typeof churnStatus>, Tone> = { goal: 'ok', ok: 'warn', over: 'bad', unknown: 'neutral' };
const CHURN_TEXT: Record<ReturnType<typeof churnStatus>, string> = {
  goal: 'At or under the 3% goal',
  ok: 'Under the 5% limit, above goal',
  over: 'Over the 5% limit',
  unknown: 'No paying base 30 days ago',
};

function sum(a: readonly number[] | null): number | null {
  return a ? a.reduce((x, y) => x + y, 0) : null;
}

export default async function KpisPage() {
  await requireSession();
  const now = await requestNow();
  const [founder, series, usersRes, subs] = await Promise.all([getFounderDashboard(30), loadDailySeries(30), getAllUsers(), getSubscriptions()]);
  const { money, funnel } = founder;

  const paidUsers = new Set((subs ?? []).filter((s) => isPaying(s, PRICES, now) || isFailedPayment(s)).map((s) => s.user_id));
  const t2p =
    usersRes && subs
      ? trialToPaid(usersRes.users.map((u) => ({ createdAt: u.created_at, paid: paidUsers.has(u.id) })), now, TRIAL_DAYS, 30)
      : null;
  const churn = churnStatus(money?.churnPct, CHURN_TARGET_PCT, CHURN_GOAL_PCT);
  const outbound30 = sum(series.outbound);
  const connected30 = sum(series.connected);
  const connectRate = pctOf(connected30, outbound30);
  const connectSeries = series.connected && series.outbound ? ratioSeries(series.connected, series.outbound) : null;
  const callsPerDay = series.calls ? perDay(series.calls) : null;
  const firstConnected = funnel?.steps.find((s) => s.key === 'first_connected');
  const activation = firstConnected ? pctOf(firstConnected.count, funnel?.signups) : null;
  const labels = dayLabels(30, now);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Stats"
        title="KPIs"
        description="The numbers that run the business. Daily series cover the last 30 UTC days; every value is computed from live rows."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="MRR" value={usd(money?.mrr)} hint="paying; annual billed ÷ 12" spark={series.newPaid} />
        <Stat label="ARR" value={usd(money?.arr)} hint="MRR × 12" />
        <Stat label="ARPA" value={usd(arpa(money?.mrr, money?.paying), 2)} hint={`${num(money?.paying)} paying accounts`} />
        <Stat label="New paid (30d)" value={num(sum(series.newPaid))} hint="paid subscriptions started" spark={series.newPaid} />
        <Stat
          label="Trial → paid"
          value={pct(t2p?.pct)}
          hint={t2p ? `${t2p.paid} of ${t2p.cohort} signups ${TRIAL_DAYS + 30}–${TRIAL_DAYS} days old` : 'unavailable'}
        />
        <Stat
          label="Activation (30d)"
          value={pct(activation)}
          hint={firstConnected ? `${firstConnected.count} of ${funnel?.signups} reached a connected call` : 'unavailable'}
          href="/marketing#funnel"
        />
        <Stat label="Connect rate (30d)" value={pct(connectRate)} hint={`${num(connected30)} of ${num(outbound30)} outbound`} spark={connectSeries} />
        <Stat label="Calls / day" value={callsPerDay == null ? '—' : String(callsPerDay)} hint={series.callsCapped ? 'capped at 50k rows' : '30-day mean'} spark={series.calls} />
      </div>

      <Panel
        id="churn"
        title="Churn"
        description="Cancelled in the last 30 days ÷ accounts paying 30 days ago."
        actions={<Badge tone={CHURN_TONE[churn]}>{CHURN_TEXT[churn]}</Badge>}
      >
        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:items-center">
          <div>
            <p className="font-display text-[44px] font-semibold leading-none tracking-[-0.03em] tnum">{pct(money?.churnPct)}</p>
            <p className="mt-2 text-[12.5px] text-muted">
              {money?.churnPct == null ? 'Needs a paying base from 30 days ago.' : `${money.cancelledLast30} cancelled of ${money.churnBase} paying.`}{' '}
              {money ? `${money.cancelling} set to cancel at period end.` : ''}
            </p>
          </div>
          <Meter
            label="Churn against goal and limit"
            value={money?.churnPct ?? null}
            max={10}
            tone={CHURN_TONE[churn] === 'neutral' ? 'accent' : CHURN_TONE[churn]}
            marks={[
              { at: CHURN_GOAL_PCT, label: `goal ${CHURN_GOAL_PCT}%` },
              { at: CHURN_TARGET_PCT, label: `limit ${CHURN_TARGET_PCT}%` },
            ]}
          />
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Calls per day" description={`${num(sum(series.calls))} calls in 30 days`}>
          {series.calls ? <BarSeries values={series.calls} labels={labels} label="Calls per day" /> : <p className="text-[13px] text-subtle">Unavailable.</p>}
        </Panel>
        <Panel title="Signups per day" description={`${num(sum(series.signups))} signups in 30 days`}>
          {series.signups ? <BarSeries values={series.signups} labels={labels} label="Signups per day" tone="info" /> : <p className="text-[13px] text-subtle">Unavailable.</p>}
        </Panel>
        <Panel title="New paid per day" description={`${num(sum(series.newPaid))} in 30 days`}>
          {series.newPaid ? <BarSeries values={series.newPaid} labels={labels} label="New paid subscriptions per day" tone="ok" /> : <p className="text-[13px] text-subtle">Unavailable.</p>}
        </Panel>
        <Panel title="Connect rate per day" description="Connected ÷ outbound, % per day">
          {connectSeries ? (
            <Sparkline values={connectSeries} className="h-24 w-full" />
          ) : (
            <p className="text-[13px] text-subtle">Unavailable.</p>
          )}
        </Panel>
      </div>

      <p className="text-[11.5px] leading-relaxed text-subtle">
        Definitions: connected = outbound, not voicemail, answered or with talk time. Trial → paid = accounts whose {TRIAL_DAYS}-day trial
        ended in the last 30 days and that pay now (or owe a failed payment). Activation = 30-day signups that reached a connected call
        through every earlier step. Sandbox purchases are excluded unless WHOP_SANDBOX is on.
      </p>
    </div>
  );
}
