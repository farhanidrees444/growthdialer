import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  Activity,
  CircleDollarSign,
  CreditCard,
  Filter,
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
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { StatTile } from '@/components/ui/stat-tile';
import { StatusBadge } from '@/components/ui/status-badge';
import { AlertsPanel } from '@/components/admin/alerts-panel';
import { getPlatformAdmin } from '@/lib/admin/access';
import { loadFounderDashboard } from '@/lib/admin/load';
import {
  FUNNEL_WINDOWS,
  funnelStepLabel,
  parseFunnelWindow,
  weakFunnelSteps,
} from '@/lib/admin/funnel';
import {
  BALANCE_ALERT_USD,
  CHURN_GOAL_PCT,
  CHURN_TARGET_PCT,
  connectedRatePct,
  deriveAlerts,
  FUNNEL_STEP_MIN_PCT,
} from '@/lib/admin/metrics';
import { cn } from '@/lib/utils';

const NA = 'unavailable';

function usd(n: number | null | undefined, digits = 0): string {
  if (n == null || !Number.isFinite(n)) return NA;
  return n.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function num(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return NA;
  return n.toLocaleString('en-US');
}

function pct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return NA;
  return `${n}%`;
}

function date(iso: string | null | undefined): string {
  if (!iso) return '—';
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '—';
  return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

function Unavailable({ what }: { what: string }) {
  return <p className="text-[13px] text-gd-fg-subtle">{what} is unavailable right now.</p>;
}

function WindowToggle({ value }: { value: number }) {
  return (
    <div
      role="group"
      aria-label="Funnel signup window"
      className="inline-flex gap-0.5 rounded-gd-md border border-gd-line bg-gd-sunken p-0.5"
    >
      {FUNNEL_WINDOWS.map((days) => {
        const active = value === days;
        return (
          <Link
            key={days}
            href={`/admin?window=${days}`}
            scroll={false}
            aria-current={active ? 'true' : undefined}
            className={cn(
              'inline-flex h-7 items-center rounded-[6px] px-2.5 text-xs font-medium outline-none transition-colors focus-visible:shadow-[var(--gd-ring)]',
              active ? 'bg-gd-panel text-gd-fg shadow-gd-1' : 'text-gd-fg-subtle hover:text-gd-fg',
            )}
          >
            {days}d
          </Link>
        );
      })}
    </div>
  );
}

const th = 'px-4 py-2 text-left text-[11.5px] font-medium uppercase tracking-wide text-gd-fg-subtle';
const td = 'px-4 py-2.5 text-[13px] text-gd-fg-muted';

export default async function FounderDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // Layouts and pages render in parallel: check here too, before any data loads.
  if (!(await getPlatformAdmin())) notFound();

  const windowDays = parseFunnelWindow((await searchParams).window);
  const data = await loadFounderDashboard(windowDays);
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

  const generated = new Date(data.generatedAt).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short',
  });

  return (
    <main className="flex-1 overflow-y-auto px-4 py-5 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <PageHeader
          title="Founder"
          badge="Admin only"
          description={`Revenue, activation, usage and ops across every account. Generated ${generated}.`}
        >
          {ops.billingSandbox && <StatusBadge tone="warn">Sandbox billing data</StatusBadge>}
          {!ops.billingEnabled && <StatusBadge tone="neutral">Billing off</StatusBadge>}
        </PageHeader>

        <AlertsPanel alerts={alerts} />

        {/* 1. Money */}
        <section id="money" className="space-y-3 scroll-mt-4">
          <h2 className="text-[13px] font-semibold uppercase tracking-wide text-gd-fg-subtle">Money</h2>
          {!money ? (
            <SectionCard>
              <Unavailable what="Subscription data" />
            </SectionCard>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatTile label="MRR" value={usd(money.mrr)} icon={CircleDollarSign} hint={`${num(money.seats)} paid seats`} />
                <StatTile label="ARR" value={usd(money.arr)} icon={LineChart} hint="MRR × 12" />
                <StatTile
                  label="Paying accounts"
                  value={num(money.paying)}
                  icon={Users}
                  hint={money.cancelling ? `${money.cancelling} cancelling at period end` : 'none cancelling'}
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

              <SectionCard
                title="Failed and past-due payments"
                icon={CreditCard}
                description="From the subscriptions table, synced from Whop memberships."
                flush
              >
                {data.failedPayments.length === 0 ? (
                  <p className="px-4 py-4 text-[13px] text-gd-fg-subtle">No failed payments.</p>
                ) : (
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
                              <span className="text-gd-fg">{row.emailDomain}</span>
                              <span className="ml-2 font-mono text-[11px] text-gd-fg-subtle">{row.userId.slice(0, 8)}</span>
                            </td>
                            <td className={td}>
                              {row.plan} · {row.cycle}
                            </td>
                            <td className={cn(td, 'tabular-nums')}>{row.seats}</td>
                            <td className={td}>
                              <StatusBadge tone="danger">{row.status.replace('_', ' ')}</StatusBadge>
                            </td>
                            <td className={td}>{date(row.periodEnd)}</td>
                            <td className={td}>{date(row.updatedAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </SectionCard>
            </>
          )}
        </section>

        {/* 2. Activation funnel */}
        <SectionCard
          id="funnel"
          title="Activation funnel"
          icon={Filter}
          description={`Users who signed up in the last ${windowDays} days. Strict order: each step counts only people who also reached every step before it.`}
          actions={<WindowToggle value={windowDays} />}
          className="scroll-mt-4"
        >
          {!funnel ? (
            <Unavailable what="Signup data" />
          ) : funnel.signups === 0 ? (
            <p className="text-[13px] text-gd-fg-subtle">No signups in the last {windowDays} days.</p>
          ) : (
            <div className="space-y-2.5">
              {funnel.steps.map((step, i) => {
                const worst = funnel.biggestDropKey === step.key;
                const weak = i > 0 && funnel.steps[i - 1].count >= 5 && step.pctOfPrevious < FUNNEL_STEP_MIN_PCT;
                return (
                  <div
                    key={step.key}
                    className={cn(
                      'rounded-gd-md border px-3 py-2.5',
                      worst ? 'border-gd-danger/40 bg-gd-danger-soft' : 'border-gd-line bg-gd-raised/40',
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-5 text-right font-mono text-[11px] text-gd-fg-subtle">{i + 1}</span>
                        <span className="text-[13.5px] font-medium text-gd-fg">{step.label}</span>
                        {worst && <StatusBadge tone="danger">Biggest drop</StatusBadge>}
                        {!worst && weak && <StatusBadge tone="warn">Under {FUNNEL_STEP_MIN_PCT}%</StatusBadge>}
                      </div>
                      <div className="flex items-center gap-4 text-[12.5px] tabular-nums text-gd-fg-muted">
                        <span className="font-semibold text-gd-fg">{num(step.count)}</span>
                        <span>{step.pctOfSignups}% of signups</span>
                        {i > 0 && (
                          <span className={cn(worst && 'text-gd-danger')}>
                            {step.pctOfPrevious}% from previous
                            {step.dropFromPrevious > 0 ? ` (−${step.dropFromPrevious})` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gd-sunken" aria-hidden>
                      <div
                        className={cn('h-full rounded-full', worst ? 'bg-gd-danger' : 'bg-gd-accent')}
                        style={{ width: `${Math.max(step.pctOfSignups, step.count > 0 ? 1 : 0)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              <p className="pt-1 text-[12px] text-gd-fg-subtle">
                Sources: auth users (signup date) · purchased_numbers (ever held one) · leads (not deleted, not tagged or
                sourced “sample”) · calls (outbound; connected = answered or duration &gt; 0, not voicemail) ·
                subscriptions (paying or past due now).
                {data.funnelCapped && ' Only the 500 most recent signups in the window are counted.'}
              </p>
            </div>
          )}
        </SectionCard>

        {/* 3. Usage */}
        <section id="usage" className="space-y-3 scroll-mt-4">
          <h2 className="text-[13px] font-semibold uppercase tracking-wide text-gd-fg-subtle">Usage</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="Calls today" value={num(usage.callsToday)} icon={PhoneCall} hint="since 00:00 UTC, all directions" />
            <StatTile label="Calls (7d)" value={num(usage.calls7d)} icon={PhoneOutgoing} hint={`${num(usage.outbound7d)} outbound`} />
            <StatTile
              label="Connected rate (7d)"
              value={pct(connectedRate)}
              icon={Activity}
              hint={`${num(usage.connected7d)} connected outbound`}
            />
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
            <StatTile label="Total users" value={num(data.totalUsers)} icon={UserPlus} hint={data.usersCapped ? 'first 10,000 read' : 'all accounts'} />
          </div>
        </section>

        {/* 4. Ops health */}
        <SectionCard id="ops" title="Ops health" icon={ServerCog} className="scroll-mt-4">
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
                      <span className="text-[12px] text-gd-fg-subtle">
                        {ops.balance.availableCredit.toFixed(2)} available credit
                      </span>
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
                      <StatusBadge tone={ops.deploy.env === 'production' ? 'success' : 'info'}>
                        {ops.deploy.env ?? 'unknown env'}
                      </StatusBadge>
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
                <StatusBadge tone={ops.dbConfigured ? 'success' : 'danger'}>
                  Supabase service role {ops.dbConfigured ? 'ok' : 'missing'}
                </StatusBadge>
                <StatusBadge tone={ops.billingEnabled ? 'success' : 'neutral'}>
                  Billing {ops.billingEnabled ? 'on' : 'off'}
                </StatusBadge>
                <StatusBadge tone={ops.billingSandbox ? 'warn' : 'success'}>
                  Whop {ops.billingSandbox ? 'sandbox' : 'live'}
                </StatusBadge>
              </dd>
            </div>
          </dl>
        </SectionCard>

        {/* 5. Signups */}
        <SectionCard
          id="signups"
          title="Latest signups"
          icon={UserPlus}
          description="The 25 most recent accounts. Source is first-touch UTM when stored on the account, else unknown."
          flush
        >
          {!data.signups ? (
            <div className="px-4 py-4">
              <Unavailable what="Signup data" />
            </div>
          ) : data.signups.length === 0 ? (
            <p className="px-4 py-4 text-[13px] text-gd-fg-subtle">No signups yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px]">
                <thead className="border-b border-gd-line">
                  <tr>
                    <th className={th}>Email domain</th>
                    <th className={th}>Signed up</th>
                    <th className={th}>Source</th>
                    <th className={th}>Plan</th>
                    <th className={th}>Activation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gd-line">
                  {data.signups.map((s) => (
                    <tr key={s.id}>
                      <td className={td}>
                        <span className="text-gd-fg">{s.emailDomain}</span>
                        <span className="ml-2 text-[11px] text-gd-fg-subtle">{s.authMethod}</span>
                      </td>
                      <td className={cn(td, 'tabular-nums')}>{date(s.createdAt)}</td>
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
      </div>
    </main>
  );
}
