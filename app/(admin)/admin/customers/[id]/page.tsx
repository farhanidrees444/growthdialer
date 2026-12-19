import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Building2, CreditCard, Hash, PhoneCall, UserRound } from 'lucide-react';
import { SectionCard } from '@/components/ui/section-card';
import { StatTile } from '@/components/ui/stat-tile';
import { StatusBadge } from '@/components/ui/status-badge';
import { AdminPage, EmptyState, td, th } from '@/components/admin/ui';
import { requestNow, requireAdminPage } from '@/lib/admin/guard';
import { loadAccountDetail, planSummary } from '@/lib/admin/customers';
import { HEALTH_LABEL, HEALTH_TONE, pctOf } from '@/lib/admin/kpis';
import { signupSource } from '@/lib/admin/metrics';
import { dateTime, num, pct, shortDate, usd } from '@/lib/admin/format';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Account' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function duration(s: number | null): string {
  if (s == null || !Number.isFinite(s) || s <= 0) return '—';
  const m = Math.floor(s / 60);
  return m > 0 ? `${m}m ${s % 60}s` : `${s}s`;
}

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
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
    <AdminPage
      title={user.email ?? 'Account'}
      icon={UserRound}
      description={`Signed up ${shortDate(user.created_at)} · ${typeof provider === 'string' ? provider : 'email'} · source ${signupSource(meta)} · id ${user.id}`}
      actions={
        <>
          {account && (
            <span title={account.health.reasons.join(', ')}>
              <StatusBadge tone={HEALTH_TONE[account.health.level]}>{HEALTH_LABEL[account.health.level]}</StatusBadge>
            </span>
          )}
          <Link
            href="/admin/customers"
            className="inline-flex h-8 items-center gap-1.5 rounded-gd-md border border-gd-line px-2.5 text-[12.5px] text-gd-fg-muted hover:bg-gd-hover hover:text-gd-fg"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Customers
          </Link>
        </>
      }
    >
      {account && account.health.reasons.length > 0 && (
        <p className="text-[12.5px] text-gd-fg-muted">Health: {account.health.reasons.join(' · ')}</p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Plan" value={<span className="text-[18px]">{plan.label}</span>} icon={CreditCard} hint={sub ? `status ${sub.status ?? 'unknown'}` : 'no subscription row'} />
        <StatTile label="MRR" value={account && account.mrr > 0 ? usd(account.mrr) : '—'} icon={CreditCard} hint={account?.seats ? `${account.seats} seat${account.seats === 1 ? '' : 's'}` : undefined} />
        <StatTile label="Calls (30d)" value={num(account?.calls30d)} icon={PhoneCall} hint={account?.lastCallAt ? `last ${dateTime(account.lastCallAt)}` : 'no call in 90 days'} />
        <StatTile label="Connect rate (30d)" value={pct(connectRate)} icon={PhoneCall} hint={`${num(detail.connected30d)} of ${num(detail.outbound30d)} outbound`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Subscription" icon={CreditCard}>
          {!sub ? (
            <EmptyState title="No subscription">This account has never started a plan or trial.</EmptyState>
          ) : (
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-[13px]">
              <dt className="text-gd-fg-subtle">Plan</dt>
              <dd className="text-gd-fg">{sub.plan ?? '—'} · {sub.billing_cycle ?? 'monthly'}</dd>
              <dt className="text-gd-fg-subtle">Status</dt>
              <dd><StatusBadge tone={plan.tone}>{sub.status ?? 'unknown'}</StatusBadge></dd>
              <dt className="text-gd-fg-subtle">Seats</dt>
              <dd className="tabular-nums text-gd-fg">{sub.seats ?? 1}</dd>
              <dt className="text-gd-fg-subtle">Period</dt>
              <dd className="text-gd-fg-muted">{shortDate(sub.current_period_start)} → {shortDate(sub.current_period_end)}</dd>
              <dt className="text-gd-fg-subtle">Cancel at end</dt>
              <dd className="text-gd-fg-muted">{sub.cancel_at_period_end ? 'yes' : 'no'}</dd>
              <dt className="text-gd-fg-subtle">Provider</dt>
              <dd className="text-gd-fg-muted">{sub.billing_provider ?? '—'}{sub.whop_sandbox ? ' (sandbox)' : ''}</dd>
              <dt className="text-gd-fg-subtle">Updated</dt>
              <dd className="text-gd-fg-muted">{dateTime(sub.updated_at)}</dd>
            </dl>
          )}
        </SectionCard>

        <SectionCard title="Account" icon={Building2}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-[13px]">
            <dt className="text-gd-fg-subtle">Email confirmed</dt>
            <dd className="text-gd-fg-muted">{user.email_confirmed_at ? dateTime(user.email_confirmed_at) : 'no'}</dd>
            <dt className="text-gd-fg-subtle">Last sign-in</dt>
            <dd className="text-gd-fg-muted">{dateTime(user.last_sign_in_at)}</dd>
            <dt className="text-gd-fg-subtle">Leads</dt>
            <dd className="tabular-nums text-gd-fg-muted">{num(detail.leads)}</dd>
            <dt className="text-gd-fg-subtle">Workspaces</dt>
            <dd className="text-gd-fg-muted">
              {detail.workspaces == null
                ? '—'
                : detail.workspaces.length === 0
                  ? 'none'
                  : detail.workspaces.map((w) => `${w.workspace_id.slice(0, 8)} (${w.role ?? 'member'})`).join(', ')}
            </dd>
          </dl>
        </SectionCard>
      </div>

      <SectionCard title="Phone numbers" icon={Hash} flush>
        {!detail.numbers ? (
          <p className="px-4 py-4 text-[13px] text-gd-fg-subtle">Numbers could not be read.</p>
        ) : detail.numbers.length === 0 ? (
          <p className="px-4 py-4 text-[13px] text-gd-fg-subtle">No numbers.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px]">
              <thead className="border-b border-gd-line">
                <tr>
                  <th className={th}>Number</th>
                  <th className={th}>Status</th>
                  <th className={th}>Bought</th>
                  <th className={th}>Next billing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gd-line">
                {detail.numbers.map((n) => (
                  <tr key={n.phone_number}>
                    <td className={cn(td, 'font-mono text-gd-fg')}>{n.phone_number}</td>
                    <td className={td}><StatusBadge status={n.status}>{n.status ?? '—'}</StatusBadge></td>
                    <td className={td}>{shortDate(n.purchased_at)}</td>
                    <td className={td}>{shortDate(n.next_billing_date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Recent calls" icon={PhoneCall} description="Latest 15, any direction." flush>
        {!detail.recentCalls ? (
          <p className="px-4 py-4 text-[13px] text-gd-fg-subtle">Calls could not be read.</p>
        ) : detail.recentCalls.length === 0 ? (
          <p className="px-4 py-4 text-[13px] text-gd-fg-subtle">No calls yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px]">
              <thead className="border-b border-gd-line">
                <tr>
                  <th className={th}>When</th>
                  <th className={th}>Direction</th>
                  <th className={th}>Status</th>
                  <th className={th}>Duration</th>
                  <th className={th}>To</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gd-line">
                {detail.recentCalls.map((c) => (
                  <tr key={c.id}>
                    <td className={cn(td, 'whitespace-nowrap')}>{dateTime(c.created_at)}</td>
                    <td className={td}>{c.direction ?? '—'}</td>
                    <td className={td}><StatusBadge status={c.status}>{c.status ?? '—'}</StatusBadge></td>
                    <td className={cn(td, 'tabular-nums')}>{duration(c.duration_seconds)}</td>
                    <td className={cn(td, 'font-mono')}>{c.to_number ?? '—'}</td>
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
