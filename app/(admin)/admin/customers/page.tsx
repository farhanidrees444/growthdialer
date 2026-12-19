import Link from 'next/link';
import { HeartPulse, Search, Users } from 'lucide-react';
import { SectionCard } from '@/components/ui/section-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { AdminPage, TableNotice, td, th } from '@/components/admin/ui';
import { requestNow, requireAdminPage } from '@/lib/admin/guard';
import { loadAccounts } from '@/lib/admin/customers';
import { AT_RISK_NO_CALL_DAYS, HEALTH_LABEL, HEALTH_TONE, type HealthLevel } from '@/lib/admin/kpis';
import { relativeTime } from '@/lib/admin/snooze';
import { num, shortDate, usd } from '@/lib/admin/format';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Customers' };

const PAGE = 200;
const LEVELS: HealthLevel[] = ['churning', 'at_risk', 'new', 'healthy', 'inactive'];

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminPage();
  const sp = await searchParams;
  const health = first(sp.health) as HealthLevel | undefined;
  const scope = first(sp.scope) === 'all' ? 'all' : 'customers';
  const q = (first(sp.q) ?? '').trim().toLowerCase().slice(0, 100);
  const now = await requestNow();

  const data = await loadAccounts();
  const all = data.rows ?? [];
  // "Customers" = anyone with a subscription row (paying, trial, failed, cancelled); "all" includes free signups.
  const base = scope === 'all' ? all : all.filter((a) => a.sub);
  const counts = new Map<HealthLevel, number>();
  for (const a of base) counts.set(a.health.level, (counts.get(a.health.level) ?? 0) + 1);
  const filtered = base.filter((a) => (!health || a.health.level === health) && (!q || a.email.toLowerCase().includes(q)));
  const shown = filtered.slice(0, PAGE);

  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { health, scope: scope === 'all' ? 'all' : undefined, q: q || undefined, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/admin/customers?${s}` : '/admin/customers';
  };

  return (
    <AdminPage
      title="Customers"
      icon={Users}
      description={`Delivery view: every account with plan, seats, MRR, numbers, last call and health. At risk = paying or trialing with no call in ${AT_RISK_NO_CALL_DAYS} days.`}
      wide
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {LEVELS.map((level) => (
          <Link
            key={level}
            href={qs({ health: health === level ? undefined : level })}
            className={cn(
              'rounded-gd-lg border bg-gd-panel px-3.5 py-2.5 outline-none transition-colors hover:border-gd-line-strong focus-visible:shadow-[var(--gd-ring)]',
              health === level ? 'border-gd-accent-line' : 'border-gd-line',
            )}
          >
            <StatusBadge tone={HEALTH_TONE[level]}>{HEALTH_LABEL[level]}</StatusBadge>
            <p className="mt-1.5 font-display text-[20px] font-semibold tabular-nums text-gd-fg">{num(counts.get(level) ?? 0)}</p>
          </Link>
        ))}
      </div>

      <SectionCard
        title={`${num(filtered.length)} ${scope === 'all' ? 'accounts' : 'customers'}${health ? ` · ${HEALTH_LABEL[health]}` : ''}`}
        icon={HeartPulse}
        description={
          [
            scope === 'all' ? 'All signups, including free accounts without a plan.' : 'Accounts with a subscription (paying, trial, failed or cancelled).',
            filtered.length > PAGE ? `Showing the first ${PAGE}.` : '',
            ...data.notes,
            data.callsCapped ? 'Call history capped at 50k rows (90 days).' : '',
          ]
            .filter(Boolean)
            .join(' ')
        }
        actions={
          <div className="flex items-center gap-2">
            <form action="/admin/customers" className="relative hidden sm:block">
              {health && <input type="hidden" name="health" value={health} />}
              {scope === 'all' && <input type="hidden" name="scope" value="all" />}
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gd-fg-subtle" aria-hidden />
              <input
                name="q"
                defaultValue={q}
                placeholder="Filter by email"
                aria-label="Filter by email"
                className="h-7 w-48 rounded-gd-md border border-gd-line bg-gd-sunken pl-7 pr-2 text-[12.5px] text-gd-fg outline-none placeholder:text-gd-fg-subtle focus:border-gd-accent-line"
              />
            </form>
            <Link
              href={qs({ scope: scope === 'all' ? undefined : 'all' })}
              className="inline-flex h-7 items-center rounded-gd-md border border-gd-line px-2.5 text-[12px] text-gd-fg-muted hover:bg-gd-hover hover:text-gd-fg"
            >
              {scope === 'all' ? 'Customers only' : 'Include free'}
            </Link>
          </div>
        }
        flush
      >
        {!data.rows ? (
          <div className="p-4">
            <TableNotice message={data.notes.join(' ') || 'Accounts could not be read.'} />
          </div>
        ) : shown.length === 0 ? (
          <p className="px-4 py-5 text-[13px] text-gd-fg-subtle">
            {scope === 'customers' && !health && !q ? 'No customers yet. Free signups are under “Include free”.' : 'No accounts match.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px]">
              <thead className="border-b border-gd-line">
                <tr>
                  <th className={th}>Account</th>
                  <th className={th}>Plan</th>
                  <th className={cn(th, 'text-right')}>Seats</th>
                  <th className={cn(th, 'text-right')}>MRR</th>
                  <th className={cn(th, 'text-right')}>Numbers</th>
                  <th className={th}>Last call</th>
                  <th className={cn(th, 'text-right')}>Calls 30d</th>
                  <th className={th}>Health</th>
                  <th className={th}>Signed up</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gd-line">
                {shown.map((a) => (
                  <tr key={a.id} className="hover:bg-gd-hover">
                    <td className={td}>
                      <Link href={`/admin/customers/${a.id}`} className="font-medium text-gd-fg hover:underline">
                        {a.email}
                      </Link>
                    </td>
                    <td className={td}>
                      <StatusBadge tone={a.planTone}>{a.planLabel}</StatusBadge>
                    </td>
                    <td className={cn(td, 'text-right tabular-nums')}>{a.seats ?? '—'}</td>
                    <td className={cn(td, 'text-right tabular-nums', a.mrr > 0 && 'text-gd-fg')}>{a.mrr > 0 ? usd(a.mrr) : '—'}</td>
                    <td className={cn(td, 'text-right tabular-nums')}>{num(a.numbers)}</td>
                    <td className={cn(td, 'whitespace-nowrap')}>
                      {a.lastCallAt ? relativeTime(Date.parse(a.lastCallAt), now) : a.calls30d == null ? '—' : 'none in 90d'}
                    </td>
                    <td className={cn(td, 'text-right tabular-nums')}>{num(a.calls30d)}</td>
                    <td className={td}>
                      <span title={a.health.reasons.join(', ')}>
                        <StatusBadge tone={HEALTH_TONE[a.health.level]}>{HEALTH_LABEL[a.health.level]}</StatusBadge>
                      </span>
                    </td>
                    <td className={cn(td, 'whitespace-nowrap tabular-nums')}>{shortDate(a.createdAt)}</td>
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
