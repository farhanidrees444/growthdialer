import Link from 'next/link';
import {
  Activity,
  ArrowUpRight,
  CircleDollarSign,
  CreditCard,
  Gauge,
  Hash,
  LineChart,
  PhoneCall,
  PhoneOutgoing,
  Rocket,
  ServerCog,
  TrendingDown,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { SectionCard } from '@/components/ui/section-card';
import { StatTile } from '@/components/ui/stat-tile';
import { StatusBadge } from '@/components/ui/status-badge';
import { AlertsPanel } from '@/components/admin/alerts-panel';
import { FunnelCard } from '@/components/admin/funnel-card';
import { AdminPage, td, th } from '@/components/admin/ui';
import { requireAdminPage } from '@/lib/admin/guard';
import { getFounderDashboard } from '@/lib/admin/load';
import { funnelStepLabel, parseFunnelWindow, weakFunnelSteps } from '@/lib/admin/funnel';
import {
  BALANCE_ALERT_USD,
  CHURN_GOAL_PCT,
  CHURN_TARGET_PCT,
  connectedRatePct,
  deriveAlerts,
  FUNNEL_STEP_MIN_PCT,
} from '@/lib/admin/metrics';
import { dateTime, num, pct, shortDate, usd } from '@/lib/admin/format';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Overview' };

export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminPage();

  const windowDays = parseFunnelWindow((await searchParams).window);
  const data = await getFounderDashboard(windowDays);
  const { money, funnel, usage, ops } = data;

  const connectedRate = connectedRatePct(usage.connected7d, usage.outbound7d);
  const balanceUsd = ops.balance && ops.balance.currency.toUpperCase() === 'USD' ? ops.balance.amount : null;
  const alerts = deriveAlerts({
    balanceUsd,
    failedPayments: data.failedPayments.length,
    churnPct: money?.churnPct ?? null,
    weakSteps: funnel ? weakFunnelSteps(funnel, FUNNEL_STEP_MIN_PCT) : [],
    funnelWindowDays: windowDays,
    numbersReleasingSoon: usage.numbersReleasingSoon ?? 0,
    now: data.generatedAt,
  });

  return (
    <AdminPage
      title="Overview"
      icon={Gauge}
      description={`Revenue, activation, usage and ops across every account. Generated ${dateTime(data.generatedAt)}.`}
      actions={
        <>
          {ops.billingSandbox && <StatusBadge tone="warn">Sandbox billing data</StatusBadge>}
          {!ops.billingEnabled && <StatusBadge tone="neutral">Billing off</StatusBadge>}
        </>
      }
    >
      <AlertsPanel alerts={alerts} />

      {/* Money */}
      <section id="money" className="scroll-mt-28 space-y-3">
        <h2 className="text-[12px] font-semibold uppercase tracking-wide text-gd-fg-subtle">Money</h2>
        {!money ? (
          <SectionCard>
            <p className="text-[13px] text-gd-fg-subtle">Subscription data is unavailable right now.</p>
          </SectionCard>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatTile label="MRR" value={usd(money.mrr)} icon={CircleDollarSign} hint={`${num(money.seats)} paid seats`} href="/admin/kpis" />
              <StatTile label="ARR" value={usd(money.arr)} icon={LineChart} hint="MRR × 12" />
              <StatTile
                label="Paying accounts"
                value={num(money.paying)}
                icon={Users}
                hint={money.cancelling ? `${money.cancelling} cancelling at period end` : 'none cancelling'}
                href="/admin/customers"
              />
              <StatTile label="Trials" value={num(money.trials)} icon={Rocket} hint="trialing now" />
              <StatTile label="New paid this month" value={num(money.newPaidThisMonth)} icon={UserPlus} hint="UTC month" />
              <StatTile label="Cancelled this month" value={num(money.cancelledThisMonth)} icon={TrendingDown} hint="UTC month" />
              <StatTile
                label="Churn (30d)"
                value={pct(money.churnPct)}
                icon={Activity}
                hint={
                  money.churnPct == null
                    ? 'no paying base 30 days ago'
                    : `${money.cancelledLast30} of ${money.churnBase} · goal ≤ ${CHURN_GOAL_PCT}%, limit ${CHURN_TARGET_PCT}%`
                }
                className={cn(
                  money.churnPct != null && money.churnPct > CHURN_TARGET_PCT && 'border-gd-danger/50',
                  money.churnPct != null && money.churnPct > CHURN_GOAL_PCT && money.churnPct <= CHURN_TARGET_PCT && 'border-gd-warn/40',
                )}
              />
              <StatTile
                label="Failed payments"
                value={num(data.failedPayments.length)}
                icon={CreditCard}
                hint="past due or unpaid"
                className={cn(data.failedPayments.length > 0 && 'border-gd-danger/40')}
              />
            </div>

            {data.failedPayments.length > 0 && (
              <SectionCard title="Failed and past-due payments" icon={CreditCard} description="Synced from Whop memberships." flush>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px]">
                    <thead className="border-b border-gd-line">
                      <tr>
                        <th className={th}>Account</th>
                        <th className={th}>Plan</th>
                        <th className={th}>Seats</th>
                        <th className={th}>Status</th>
                        <th className={th}>Period end</th>
                        <th className={th}>Last update</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gd-line">
                      {data.failedPayments.map((row) => (
                        <tr key={row.userId}>
                          <td className={td}>
                            <Link href={`/admin/customers/${row.userId}`} className="text-gd-fg hover:underline">
                              {row.emailDomain}
                            </Link>
                            <span className="ml-2 font-mono text-[11px] text-gd-fg-subtle">{row.userId.slice(0, 8)}</span>
                          </td>
                          <td className={td}>
                            {row.plan} · {row.cycle}
                          </td>
                          <td className={cn(td, 'tabular-nums')}>{row.seats}</td>
                          <td className={td}>
                            <StatusBadge tone="danger">{row.status.replace('_', ' ')}</StatusBadge>
                          </td>
                          <td className={td}>{shortDate(row.periodEnd)}</td>
                          <td className={td}>{shortDate(row.updatedAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </SectionCard>
            )}
          </>
        )}
      </section>

      {/* Usage */}
      <section id="usage" className="scroll-mt-28 space-y-3">
        <h2 className="text-[12px] font-semibold uppercase tracking-wide text-gd-fg-subtle">Usage</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Calls today" value={num(usage.callsToday)} icon={PhoneCall} hint="since 00:00 UTC, all directions" />
          <StatTile label="Calls (7d)" value={num(usage.calls7d)} icon={PhoneOutgoing} hint={`${num(usage.outbound7d)} outbound`} />
          <StatTile label="Connected rate (7d)" value={pct(connectedRate)} icon={Activity} hint={`${num(usage.connected7d)} connected outbound`} />
          <StatTile
            label="Active users (7d)"
            value={num(usage.dialingUsers7d)}
            icon={Users}
            hint={`placed a call · ${num(usage.signedInUsers7d)} signed in`}
          />
          <StatTile label="Numbers owned" value={num(usage.numbersOwned)} icon={Hash} hint="active lines" />
          <StatTile
            label="Numbers releasing soon"
            value={num(usage.numbersReleasingSoon)}
            icon={Hash}
            hint="within 3 days, owner has no plan"
            className={cn((usage.numbersReleasingSoon ?? 0) > 0 && 'border-gd-warn/40')}
          />
          <StatTile label="Total users" value={num(data.totalUsers)} icon={UserPlus} hint={data.usersCapped ? 'first 10,000 read' : 'all accounts'} href="/admin/customers" />
        </div>
      </section>

      <FunnelCard funnel={funnel} windowDays={windowDays} capped={data.funnelCapped} basePath="/admin" />

      {/* Ops */}
      <SectionCard id="ops" title="Ops health" icon={ServerCog} className="scroll-mt-28">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="flex items-center gap-1.5 text-[12.5px] font-medium text-gd-fg-muted">
              <Wallet className="h-3.5 w-3.5" aria-hidden /> Telnyx balance
            </dt>
            <dd className="mt-1.5">
              {!ops.balanceConfigured ? (
                <span className="text-[13px] text-gd-fg-subtle">TELNYX_API_KEY not set</span>
              ) : !ops.balance ? (
                <StatusBadge tone="neutral">unavailable</StatusBadge>
              ) : (
                <span className="flex flex-wrap items-baseline gap-2">
                  <span
                    className={cn(
                      'font-display text-[22px] font-semibold tabular-nums',
                      balanceUsd != null && balanceUsd < BALANCE_ALERT_USD ? 'text-gd-danger' : 'text-gd-fg',
                    )}
                  >
                    {ops.balance.amount.toFixed(2)} {ops.balance.currency}
                  </span>
                  {ops.balance.availableCredit != null && (
                    <span className="text-[12px] text-gd-fg-subtle">{ops.balance.availableCredit.toFixed(2)} available credit</span>
                  )}
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-1.5 text-[12.5px] font-medium text-gd-fg-muted">
              <Rocket className="h-3.5 w-3.5" aria-hidden /> Deploy
            </dt>
            <dd className="mt-1.5 space-y-1 text-[13px] text-gd-fg-muted">
              {ops.deploy.sha || ops.deploy.env ? (
                <>
                  <p className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone={ops.deploy.env === 'production' ? 'success' : 'info'}>{ops.deploy.env ?? 'unknown env'}</StatusBadge>
                    {ops.deploy.sha && <code className="font-mono text-[12px] text-gd-fg">{ops.deploy.sha.slice(0, 7)}</code>}
                    {ops.deploy.ref && <span className="text-gd-fg-subtle">{ops.deploy.ref}</span>}
                  </p>
                  {ops.deploy.message && <p className="truncate text-gd-fg-subtle">{ops.deploy.message}</p>}
                </>
              ) : (
                <span className="text-gd-fg-subtle">Local build (no Vercel env)</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="flex items-center gap-1.5 text-[12.5px] font-medium text-gd-fg-muted">
              <ServerCog className="h-3.5 w-3.5" aria-hidden /> Services
            </dt>
            <dd className="mt-1.5 flex flex-wrap gap-1.5">
              <StatusBadge tone={ops.dbConfigured ? 'success' : 'danger'}>Supabase service role {ops.dbConfigured ? 'ok' : 'missing'}</StatusBadge>
              <StatusBadge tone={ops.billingEnabled ? 'success' : 'neutral'}>Billing {ops.billingEnabled ? 'on' : 'off'}</StatusBadge>
              <StatusBadge tone={ops.billingSandbox ? 'warn' : 'success'}>Whop {ops.billingSandbox ? 'sandbox' : 'live'}</StatusBadge>
            </dd>
          </div>
        </dl>
      </SectionCard>

      {/* Latest signups */}
      <SectionCard
        id="signups"
        title="Latest signups"
        icon={UserPlus}
        description="The 25 most recent accounts. Source is first-touch UTM when stored on the account."
        actions={
          <Link href="/admin/acquisition" className="inline-flex items-center gap-1 text-[12.5px] text-gd-fg-muted hover:text-gd-fg">
            All signups <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        }
        flush
      >
        {!data.signups ? (
          <p className="px-4 py-4 text-[13px] text-gd-fg-subtle">Signup data is unavailable right now.</p>
        ) : data.signups.length === 0 ? (
          <p className="px-4 py-4 text-[13px] text-gd-fg-subtle">No signups yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px]">
              <thead className="border-b border-gd-line">
                <tr>
                  <th className={th}>Account</th>
                  <th className={th}>Signed up</th>
                  <th className={th}>Source</th>
                  <th className={th}>Plan</th>
                  <th className={th}>Activation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gd-line">
                {data.signups.map((s) => (
                  <tr key={s.id} className="hover:bg-gd-hover">
                    <td className={td}>
                      <Link href={`/admin/customers/${s.id}`} className="text-gd-fg hover:underline">
                        {s.email || s.emailDomain}
                      </Link>
                      <span className="ml-2 text-[11px] text-gd-fg-subtle">{s.authMethod}</span>
                    </td>
                    <td className={cn(td, 'tabular-nums')}>{shortDate(s.createdAt)}</td>
                    <td className={td}>{s.source}</td>
                    <td className={td}>
                      <StatusBadge tone={s.planTone}>{s.planState}</StatusBadge>
                    </td>
                    <td className={td}>
                      <StatusBadge tone={s.step === 'paid' ? 'success' : s.step === 'signed_up' ? 'neutral' : 'info'}>
                        {funnelStepLabel(s.step)}
                      </StatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </AdminPage>
  );
}
