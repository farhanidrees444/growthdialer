import type { Metadata } from 'next';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { requireSession } from '@/lib/auth/session';
import { requestNow } from '@/lib/now';
import { accountFacts, loadAccounts } from '@/lib/data/customers';
import { inUserSegment, isUserSegment, USER_SEGMENT_LABEL } from '@/lib/logic/users';
import { AT_RISK_NO_CALL_DAYS, HEALTH_LABEL, HEALTH_TONE, type HealthLevel } from '@/lib/logic/kpis';
import { relativeTime } from '@/lib/logic/snooze';
import { num, shortDate, usd } from '@/lib/logic/format';
import { cn } from '@/lib/cn';
import { Badge, Dot, Empty, Notice, PageHeader, Panel, Table, inputCls, td, th, toneOf, tr } from '@/components/ui';

export const metadata: Metadata = { title: 'Customers' };

const PAGE = 200;
const LEVELS: HealthLevel[] = ['churning', 'at_risk', 'new', 'healthy', 'inactive'];

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function CustomersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSession();
  const sp = await searchParams;
  const healthRaw = first(sp.health);
  const health = LEVELS.includes(healthRaw as HealthLevel) ? (healthRaw as HealthLevel) : undefined;
  const segRaw = first(sp.segment);
  const segment = isUserSegment(segRaw) ? segRaw : undefined;
  // A segment (from the Overview Users strip) always looks at every account.
  const scope = segment || first(sp.scope) === 'all' ? ('all' as const) : ('customers' as const);
  const q = (first(sp.q) ?? '').trim().toLowerCase().slice(0, 100);
  const now = await requestNow();
  const data = await loadAccounts();
  const all = data.rows ?? [];
  // "Customers" = anyone with a subscription row; "all" includes free signups.
  const base = scope === 'all' ? all : all.filter((a) => a.sub);
  const counts = new Map<HealthLevel, number>();
  for (const a of base) counts.set(a.health.level, (counts.get(a.health.level) ?? 0) + 1);
  const filtered = base.filter(
    (a) =>
      (!health || a.health.level === health) &&
      (!segment || inUserSegment(accountFacts(a, now), segment, now)) &&
      (!q || a.email.toLowerCase().includes(q)),
  );
  const shown = filtered.slice(0, PAGE);

  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { health, scope: scope === 'all' ? 'all' : undefined, segment, q: q || undefined, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/customers?${s}` : '/customers';
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Delivery"
        title="Customers"
        description={`Every account with plan, seats, MRR, numbers, last call and health. At risk = paying or trialing with no call in ${AT_RISK_NO_CALL_DAYS} days.`}
      />

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {LEVELS.map((level) => (
          <Link
            key={level}
            href={qs({ health: health === level ? undefined : level })}
            aria-current={health === level ? 'true' : undefined}
            className={cn(
              'rounded-lg border bg-panel px-3.5 py-3 transition-colors hover:border-line-strong',
              health === level ? 'border-accent-line bg-accent-soft' : 'border-line',
            )}
          >
            <p className="flex items-center gap-1.5 text-[11.5px] text-muted">
              <Dot tone={toneOf(HEALTH_TONE[level])} />
              {HEALTH_LABEL[level]}
            </p>
            <p className="mt-1 font-display text-[22px] font-semibold leading-none tnum">{num(counts.get(level) ?? 0)}</p>
          </Link>
        ))}
      </div>

      <Panel
        title={`${num(filtered.length)} ${scope === 'all' ? 'accounts' : 'customers'}${segment ? ` · ${USER_SEGMENT_LABEL[segment]}` : ''}${health ? ` · ${HEALTH_LABEL[health]}` : ''}`}
        description={filtered.length > PAGE ? `Showing the first ${PAGE}, highest MRR first.` : 'Highest MRR first.'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <form action="/customers" className="relative">
              {health && <input type="hidden" name="health" value={health} />}
              {scope === 'all' && <input type="hidden" name="scope" value="all" />}
              {segment && <input type="hidden" name="segment" value={segment} />}
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle" aria-hidden />
              <input name="q" defaultValue={q} placeholder="Filter by email" aria-label="Filter by email" className={cn(inputCls, 'h-8 w-48 pl-8 text-[12.5px]')} />
            </form>
            {segment && (
              <Link
                href={qs({ segment: undefined })}
                className="inline-flex h-7 items-center gap-1.5 rounded-full border border-accent-line bg-accent-soft px-2.5 text-[12px] font-medium text-accent-text hover:border-accent"
                title="Clear this filter"
              >
                {USER_SEGMENT_LABEL[segment]} <span aria-hidden>×</span>
              </Link>
            )}
            <div className="flex rounded-md border border-line bg-raised p-0.5 text-[12px]">
              <Link href={qs({ scope: undefined, segment: undefined })} className={cn('rounded-[5px] px-2 py-0.5', scope === 'customers' ? 'bg-panel text-fg shadow-sm' : 'text-subtle')}>
                With plan
              </Link>
              <Link href={qs({ scope: 'all' })} className={cn('rounded-[5px] px-2 py-0.5', scope === 'all' ? 'bg-panel text-fg shadow-sm' : 'text-subtle')}>
                All signups
              </Link>
            </div>
          </div>
        }
      >
        {data.notes.length > 0 && (
          <div className="mb-4">
            <Notice>{data.notes.join(' ')}</Notice>
          </div>
        )}
        {!data.rows ? (
          <Empty title="Accounts unavailable">Check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.</Empty>
        ) : shown.length === 0 ? (
          <Empty title="No accounts match" />
        ) : (
          <Table>
            <thead>
              <tr>
                <th className={th}>Account</th>
                <th className={th}>Plan</th>
                <th className={cn(th, 'text-right')}>Seats</th>
                <th className={cn(th, 'text-right')}>MRR</th>
                <th className={cn(th, 'text-right')}>Numbers</th>
                <th className={cn(th, 'text-right')}>Calls 30d</th>
                <th className={th}>Last call</th>
                <th className={th}>Health</th>
                <th className={th}>Joined</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a.id} className={tr}>
                  <td className={cn(td, 'max-w-[16rem] truncate')}>
                    <Link href={`/customers/${a.id}`} className="hover:underline">
                      {a.email}
                    </Link>
                  </td>
                  <td className={td}>
                    <Badge tone={toneOf(a.planTone)}>{a.planLabel}</Badge>
                  </td>
                  <td className={cn(td, 'text-right tnum')}>{a.seats ?? '—'}</td>
                  <td className={cn(td, 'text-right tnum')}>{a.mrr > 0 ? usd(a.mrr) : '—'}</td>
                  <td className={cn(td, 'text-right tnum')}>{num(a.numbers)}</td>
                  <td className={cn(td, 'text-right tnum')}>{num(a.calls30d)}</td>
                  <td className={cn(td, 'whitespace-nowrap text-muted')}>{a.lastCallAt ? relativeTime(Date.parse(a.lastCallAt), now) : '—'}</td>
                  <td className={td}>
                    <span title={a.health.reasons.join(', ')}>
                      <Badge tone={toneOf(HEALTH_TONE[a.health.level])}>{HEALTH_LABEL[a.health.level]}</Badge>
                    </span>
                  </td>
                  <td className={cn(td, 'whitespace-nowrap text-muted')}>{shortDate(a.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>
    </div>
  );
}
