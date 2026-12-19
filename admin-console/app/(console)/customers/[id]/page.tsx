import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { requireSession } from '@/lib/auth/session';
import { requestNow } from '@/lib/now';
import { loadAccountDetail, planSummary } from '@/lib/data/customers';
import { HEALTH_LABEL, HEALTH_TONE, pctOf } from '@/lib/logic/kpis';
import { signupSource } from '@/lib/logic/metrics';
import { dateTime, num, pct, shortDate, usd } from '@/lib/logic/format';
import { cn } from '@/lib/cn';
import { Badge, ButtonLink, Empty, PageHeader, Panel, Stat, Table, td, th, toneOf, tr } from '@/components/ui';
import { AddReminderButton } from '@/components/reminders';

export const metadata: Metadata = { title: 'Customer' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-subtle">{k}</dt>
      <dd className="min-w-0 truncate text-fg">{children}</dd>
    </>
  );
}

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const detail = await loadAccountDetail(id);
  if (!detail) notFound();
  const { user, account } = detail;
  const now = await requestNow();
  const sub = account?.sub ?? null;
  const plan = planSummary(sub, now);
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const provider = (user.app_metadata as Record<string, unknown> | undefined)?.provider;
  const connectRate = pctOf(detail.connected30d, detail.outbound30d);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Customer"
        title={user.email ?? 'Account'}
        description={`Signed up ${shortDate(user.created_at)} · ${typeof provider === 'string' ? provider : 'email'} · source ${signupSource(meta)}`}
        actions={
          <>
            {account && (
              <span title={account.health.reasons.join(', ')}>
                <Badge tone={toneOf(HEALTH_TONE[account.health.level])}>{HEALTH_LABEL[account.health.level]}</Badge>
              </span>
            )}
            <AddReminderButton compact label="Follow-up" />
            {user.email && (
              <ButtonLink href={`mailto:${user.email}`} external className="h-7 px-2.5 text-[12px]">
                Email
              </ButtonLink>
            )}
            <ButtonLink href="/customers" variant="ghost" className="h-7 px-2.5 text-[12px]">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Customers
            </ButtonLink>
          </>
        }
      />

      {account && account.health.reasons.length > 0 && <p className="-mt-3 text-[12.5px] text-muted">Health: {account.health.reasons.join(' · ')}</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Plan" value={<span className="text-[17px]">{plan.label}</span>} hint={sub ? `status ${sub.status ?? 'unknown'}` : 'no subscription row'} />
        <Stat label="MRR" value={account && account.mrr > 0 ? usd(account.mrr) : '—'} hint={account?.seats ? `${account.seats} seat${account.seats === 1 ? '' : 's'}` : undefined} />
        <Stat label="Calls (30d)" value={num(account?.calls30d)} hint={account?.lastCallAt ? `last ${dateTime(account.lastCallAt)}` : 'no call in 90 days'} />
        <Stat label="Connect rate (30d)" value={pct(connectRate)} hint={`${num(detail.connected30d)} of ${num(detail.outbound30d)} outbound`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Subscription">
          {!sub ? (
            <Empty title="No subscription">This account has never started a plan or trial.</Empty>
          ) : (
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[13px]">
              <Row k="Plan">
                {sub.plan ?? '—'} · {sub.billing_cycle ?? 'monthly'}
              </Row>
              <Row k="Status">
                <Badge tone={toneOf(plan.tone)}>{sub.status ?? 'unknown'}</Badge>
              </Row>
              <Row k="Seats">{sub.seats ?? 1}</Row>
              <Row k="Period">
                {shortDate(sub.current_period_start)} → {shortDate(sub.current_period_end)}
              </Row>
              <Row k="Cancel at end">{sub.cancel_at_period_end ? 'yes' : 'no'}</Row>
              <Row k="Provider">
                {sub.billing_provider ?? '—'}
                {sub.whop_sandbox ? ' (sandbox)' : ''}
              </Row>
              <Row k="Updated">{dateTime(sub.updated_at)}</Row>
            </dl>
          )}
        </Panel>
        <Panel title="Account">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[13px]">
            <Row k="User id">
              <span className="font-mono text-[12px]">{user.id}</span>
            </Row>
            <Row k="Email confirmed">{user.email_confirmed_at ? dateTime(user.email_confirmed_at) : 'no'}</Row>
            <Row k="Last sign-in">{dateTime(user.last_sign_in_at)}</Row>
            <Row k="Leads">{num(detail.leads)}</Row>
            <Row k="Workspaces">
              {detail.workspaces == null
                ? '—'
                : detail.workspaces.length === 0
                  ? 'none'
                  : detail.workspaces.map((w) => `${w.workspace_id.slice(0, 8)} (${w.role ?? 'member'})`).join(', ')}
            </Row>
          </dl>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Phone numbers">
          {!detail.numbers ? (
            <Empty title="Unavailable" />
          ) : detail.numbers.length === 0 ? (
            <Empty title="No numbers" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <th className={th}>Number</th>
                  <th className={th}>Status</th>
                  <th className={th}>Next bill</th>
                  <th className={th}>Bought</th>
                </tr>
              </thead>
              <tbody>
                {detail.numbers.map((n) => (
                  <tr key={n.phone_number} className={tr}>
                    <td className={cn(td, 'font-mono text-[12.5px]')}>{n.phone_number}</td>
                    <td className={td}>
                      <Badge tone={n.status === 'active' ? 'ok' : 'neutral'}>{n.status ?? '—'}</Badge>
                    </td>
                    <td className={cn(td, 'text-muted')}>{shortDate(n.next_billing_date)}</td>
                    <td className={cn(td, 'text-muted')}>{shortDate(n.purchased_at)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Panel>
        <Panel title="Recent calls">
          {!detail.recentCalls ? (
            <Empty title="Unavailable" />
          ) : detail.recentCalls.length === 0 ? (
            <Empty title="No calls yet" />
          ) : (
            <Table>
              <thead>
                <tr>
                  <th className={th}>When</th>
                  <th className={th}>Direction</th>
                  <th className={th}>Status</th>
                  <th className={cn(th, 'text-right')}>Talk</th>
                </tr>
              </thead>
              <tbody>
                {detail.recentCalls.map((c) => (
                  <tr key={c.id} className={tr}>
                    <td className={cn(td, 'whitespace-nowrap text-muted')}>{dateTime(c.created_at)}</td>
                    <td className={td}>{c.direction ?? '—'}</td>
                    <td className={cn(td, 'text-muted')}>{c.status ?? '—'}</td>
                    <td className={cn(td, 'text-right tnum')}>{c.duration_seconds ? `${Math.round(c.duration_seconds)}s` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Panel>
      </div>
    </div>
  );
}
