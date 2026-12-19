import Link from 'next/link';
import { accountFacts, loadAccounts } from '@/lib/data/customers';
import { customersHref, userStripCounts, type UserSegment } from '@/lib/logic/users';
import { num } from '@/lib/logic/format';
import { cn } from '@/lib/cn';
import { Notice } from '@/components/ui';

/**
 * Overview "Users" strip, from every account in the product: each cell
 * opens Customers with that filter.
 */
export async function UsersStrip({ now }: { now: number }) {
  const data = await loadAccounts();
  if (!data.rows) return <Notice tone="warn">Users unavailable: {data.notes.join(' ') || 'check the server log.'}</Notice>;
  const c = userStripCounts(
    data.rows.map((a) => accountFacts(a, now)),
    now,
  );
  const cells: { label: string; value: number; seg?: UserSegment; sub?: string; tone?: 'ok' | 'warn' | 'bad' }[] = [
    { label: 'Total', value: c.total, sub: data.usersCapped ? 'first 10,000' : 'all signups' },
    { label: 'Free', value: c.free, seg: 'free', sub: 'no active plan' },
    { label: 'Trialing', value: c.trialing, seg: 'trialing' },
    { label: 'Paying', value: c.paying, seg: 'paying', tone: 'ok' },
    { label: 'Paying seats', value: c.payingSeats, seg: 'paying' },
    { label: 'Past due', value: c.pastDue, seg: 'past_due', tone: c.pastDue > 0 ? 'bad' : undefined },
    { label: 'Churned 30d', value: c.churned30d, seg: 'churned_30d', tone: c.churned30d > 0 ? 'warn' : undefined },
    { label: 'New today', value: c.newToday, seg: 'new_today', sub: 'since 00:00 UTC' },
    { label: 'New 7d', value: c.new7d, seg: 'new_7d' },
    { label: 'New 30d', value: c.new30d, seg: 'new_30d' },
    { label: 'Active 7d', value: c.active7d, seg: 'active_7d', sub: 'placed a call' },
  ];
  return (
    <section aria-label="Users" className="overflow-hidden rounded-lg border border-line bg-panel shadow-panel">
      <div className="flex items-center justify-between border-b border-line px-4 py-2">
        <h2 className="text-[13px] font-semibold">Users</h2>
        <Link href={customersHref()} className="text-[12px] font-medium text-accent-text hover:underline">
          All customers →
        </Link>
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-11">
        {cells.map((x) => (
          <Link
            key={x.label}
            href={customersHref(x.seg)}
            className="block border-b border-r border-line px-3 py-2.5 transition-colors hover:bg-accent-soft"
          >
            <p className="truncate text-[10.5px] font-semibold uppercase tracking-[0.05em] text-subtle">{x.label}</p>
            <p className={cn('mt-0.5 text-[20px] font-semibold leading-tight tnum', x.tone === 'ok' ? 'text-ok' : x.tone === 'bad' ? 'text-bad' : x.tone === 'warn' ? 'text-warn' : 'text-fg')}>
              {num(x.value)}
            </p>
            {x.sub && <p className="truncate text-[10.5px] text-subtle">{x.sub}</p>}
          </Link>
        ))}
      </div>
    </section>
  );
}
