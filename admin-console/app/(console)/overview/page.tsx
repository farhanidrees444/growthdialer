import type { Metadata } from 'next';
import Link from 'next/link';
import { requireSession } from '@/lib/auth/session';
import { requestNow } from '@/lib/now';
import { readEnv } from '@/lib/env';
import { getFounderDashboard } from '@/lib/data/load';
import { getDeployments } from '@/lib/data/vercel';
import { loadDailySeries } from '@/lib/data/kpi-load';
import { funnelStepLabel, parseFunnelWindow, weakFunnelSteps } from '@/lib/logic/funnel';
import {
  CHURN_GOAL_PCT,
  CHURN_TARGET_PCT,
  connectedRatePct,
  deriveAlerts,
  FUNNEL_STEP_MIN_PCT,
} from '@/lib/logic/metrics';
import { relativeTime } from '@/lib/logic/snooze';
import { dateTime, num, pct, shortDate, usd } from '@/lib/logic/format';
import { cn } from '@/lib/cn';
import { Badge, Dot, Empty, PageHeader, Panel, Stat, Table, td, th, toneOf, tr } from '@/components/ui';
import { AlertsList } from '@/components/alerts';
import { FunnelPanel } from '@/components/funnel';
import { DEPLOY_LABEL, DEPLOY_TONE } from '@/components/shell/strips';
import { UsersStrip } from '@/components/users-strip';

export const metadata: Metadata = { title: 'Overview' };

/** Greeting in the founder's time zone (ADMIN_TIMEZONE, default Asia/Karachi). Numbers elsewhere stay UTC. */
function greeting(now: number, timeZone: string): string {
  const h = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(now));
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

function timeZone(): string {
  const tz = readEnv('ADMIN_TIMEZONE') ?? 'Asia/Karachi';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

export default async function OverviewPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSession();
  const now = await requestNow();
  const windowDays = parseFunnelWindow((await searchParams).window);
  const [data, deploys, series] = await Promise.all([getFounderDashboard(windowDays), getDeployments(30), loadDailySeries(30)]);
  const { money, funnel, usage, ops } = data;
  const connectRate = connectedRatePct(usage.connected7d, usage.outbound7d);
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
  const tz = timeZone();
  const name = readEnv('ADMIN_NAME');
  const churnTone =
    money?.churnPct == null ? undefined : money.churnPct > CHURN_TARGET_PCT ? 'bad' : money.churnPct > CHURN_GOAL_PCT ? 'warn' : 'ok';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={new Date(now).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: tz })}
        title={name ? `${greeting(now, tz)}, ${name}` : greeting(now, tz)}
        description={`Everything across every account, live from the product database. Updated ${dateTime(data.generatedAt)}.`}
        actions={ops.billingSandbox ? <Badge tone="warn">Sandbox billing data</Badge> : <Badge tone="ok">Live billing</Badge>}
      />

      <UsersStrip now={now} />

      <AlertsList alerts={alerts} />

      <section id="money" className="scroll-mt-24 space-y-3">
        <h2 className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-subtle">Money</h2>
        {!money ? (
          <Empty title="Subscriptions unavailable">Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or check the server log.</Empty>
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="MRR" value={usd(money.mrr)} hint={`${usd(money.arr)} ARR · ${num(money.seats)} seats`} href="/kpis" />
            <Stat label="Paying accounts" value={num(money.paying)} hint={money.cancelling ? `${money.cancelling} cancelling at period end` : 'none cancelling'} href="/customers" />
            <Stat label="Trials" value={num(money.trials)} hint="trialing now" href="/customers" />
            <Stat label="New paid this month" value={num(money.newPaidThisMonth)} hint={`${num(money.cancelledThisMonth)} cancelled this month`} />
            <Stat
              label="Churn 30d"
              tone={churnTone}
              value={pct(money.churnPct)}
              hint={money.churnPct == null ? 'no paying base 30 days ago' : `${money.cancelledLast30} of ${money.churnBase} · goal ≤ ${CHURN_GOAL_PCT}%`}
              href="/kpis#churn"
            />
            <Stat
              label="Failed payments"
              tone={data.failedPayments.length > 0 ? 'bad' : 'ok'}
              value={num(data.failedPayments.length)}
              hint="past due or unpaid"
              href="#failed"
            />
            <Stat label="Signups (30d)" value={num(series.signups?.reduce((a, b) => a + b, 0))} hint={`${num(data.totalUsers)} users total`} spark={series.signups} href="/acquisition" />
            <Stat label="Calls (7d)" value={num(usage.calls7d)} hint={connectRate == null ? 'connect rate —' : `${connectRate}% connect rate`} spark={series.calls} href="/kpis" />
          </div>
        )}
      </section>

      {data.failedPayments.length > 0 && (
        <Panel id="failed" title="Failed and past-due payments" description="Reach out before access lapses." bodyClassName="p-4">
          <Table>
            <thead>
              <tr>
                <th className={th}>Account</th>
                <th className={th}>Plan</th>
                <th className={th}>Seats</th>
                <th className={th}>Status</th>
                <th className={th}>Period end</th>
                <th className={th}>Updated</th>
              </tr>
            </thead>
            <tbody>
              {data.failedPayments.map((r) => (
                <tr key={r.userId} className={tr}>
                  <td className={td}>
                    <Link href={`/customers/${r.userId}`} className="hover:underline">
                      {r.emailDomain}
                    </Link>
                    <span className="ml-2 font-mono text-[11px] text-subtle">{r.userId.slice(0, 8)}</span>
                  </td>
                  <td className={td}>
                    {r.plan} · {r.cycle}
                  </td>
                  <td className={cn(td, 'tnum')}>{r.seats}</td>
                  <td className={td}>
                    <Badge tone="bad">{r.status.replace('_', ' ')}</Badge>
                  </td>
                  <td className={td}>{shortDate(r.periodEnd)}</td>
                  <td className={td}>{shortDate(r.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Panel>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <FunnelPanel funnel={funnel} windowDays={windowDays} basePath="/overview" capped={data.funnelCapped} />

        <Panel id="usage" title="Usage" description="Product activity across every workspace.">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
            {[
              ['Calls today', num(usage.callsToday)],
              ['Calls 7d', num(usage.calls7d)],
              ['Connect rate 7d', pct(connectRate)],
              ['Dialing users 7d', num(usage.dialingUsers7d)],
              ['Signed in 7d', num(usage.signedInUsers7d)],
              ['Numbers owned', num(usage.numbersOwned)],
              ['Numbers releasing ≤ 3d', num(usage.numbersReleasingSoon)],
              ['Voice balance', ops.balance ? `${ops.balance.amount.toFixed(2)} ${ops.balance.currency}` : '—'],
            ].map(([k, v]) => (
              <div key={k} className="min-w-0">
                <dt className="truncate text-[11.5px] text-subtle">{k}</dt>
                <dd className="mt-0.5 font-display text-[18px] font-semibold tracking-[-0.01em] tnum">{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel
          title="Recent signups"
          description="Newest accounts, their plan and how far they got."
          actions={
            <Link href="/acquisition" className="text-[12px] text-accent-text hover:underline">
              All signups
            </Link>
          }
        >
          {!data.signups ? (
            <Empty title="Signups unavailable" />
          ) : data.signups.length === 0 ? (
            <Empty title="No signups yet" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <th className={th}>Account</th>
                  <th className={th}>Joined</th>
                  <th className={th}>Source</th>
                  <th className={th}>Plan</th>
                  <th className={th}>Furthest step</th>
                </tr>
              </thead>
              <tbody>
                {data.signups.slice(0, 10).map((s) => (
                  <tr key={s.id} className={tr}>
                    <td className={cn(td, 'max-w-[16rem] truncate')}>
                      <Link href={`/customers/${s.id}`} className="hover:underline">
                        {s.email || s.emailDomain}
                      </Link>
                    </td>
                    <td className={cn(td, 'whitespace-nowrap text-muted')}>{relativeTime(Date.parse(s.createdAt), now)}</td>
                    <td className={cn(td, 'text-muted')}>{s.source}</td>
                    <td className={td}>
                      <Badge tone={toneOf(s.planTone)}>{s.planState}</Badge>
                    </td>
                    <td className={cn(td, 'text-muted')}>{funnelStepLabel(s.step)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Panel>

        <Panel
          id="ops"
          title="Product updates"
          description="Latest product deployments."
          actions={
            <Link href="/updates" className="text-[12px] text-accent-text hover:underline">
              All updates
            </Link>
          }
        >
          {!deploys.ok ? (
            <Empty title={deploys.reason === 'not_configured' ? 'Deploy feed not connected' : 'Deploy feed unavailable'}>
              {deploys.reason === 'not_configured' ? 'Set VERCEL_API_TOKEN and VERCEL_PROJECT_ID on the console project.' : 'Try again shortly.'}
            </Empty>
          ) : deploys.rows.length === 0 ? (
            <Empty title="No deployments yet" />
          ) : (
            <ol className="space-y-3">
              {deploys.rows.slice(0, 6).map((d) => (
                <li key={d.id} className="flex items-start gap-3">
                  <Dot tone={DEPLOY_TONE[d.state]} className="mt-1.5" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] text-fg">{d.message ?? 'No commit message'}</p>
                    <p className="text-[11.5px] text-subtle">
                      {d.target === 'production' ? 'Production' : 'Preview'} · {DEPLOY_LABEL[d.state]} · {relativeTime(d.createdAt, now)}
                      {d.sha && <span className="ml-1 font-mono">{d.sha}</span>}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>
    </div>
  );
}
