import type { Metadata } from 'next';
import { ArrowUpRight } from 'lucide-react';
import { requireSession } from '@/lib/auth/session';
import { requestNow } from '@/lib/now';
import { readEnv } from '@/lib/env';
import { listExpenses } from '@/lib/data/store';
import { getSubscriptions, PRICES } from '@/lib/data/load';
import { getProductEnvNames } from '@/lib/data/vercel';
import { checkEnv, CONSOLE_ENV_CHECKS, ENV_CHECKS, type EnvCheckResult } from '@/lib/logic/helpers';
import { expensesForMonth, monthKeyUtc, profit } from '@/lib/logic/kpis';
import { expectedMonthRevenue } from '@/lib/logic/metrics';
import { usd } from '@/lib/logic/format';
import { cn } from '@/lib/cn';
import { Badge, Dot, Empty, Notice, PageHeader, Panel, Stat } from '@/components/ui';
import { AddExpenseForm, DeleteExpenseButton } from '@/components/expenses';

export const metadata: Metadata = { title: 'Management' };

function supabaseDashboard(): string {
  const url = readEnv('SUPABASE_URL') ?? readEnv('NEXT_PUBLIC_SUPABASE_URL');
  const ref = url?.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/)?.[1];
  return ref ? `https://supabase.com/dashboard/project/${ref}` : 'https://supabase.com/dashboard';
}

function EnvList({ rows }: { rows: EnvCheckResult[] }) {
  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => (
        <li key={r.name} className="flex items-start gap-3 py-2">
          <Dot tone={r.set ? 'ok' : r.required ? 'bad' : 'neutral'} className="mt-1.5" />
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[12px] text-fg">
              {r.name}
              {r.setAs && r.setAs !== r.name && <span className="text-subtle"> (as {r.setAs})</span>}
            </p>
            <p className="text-[11.5px] text-subtle">{r.purpose}</p>
          </div>
          <Badge tone={r.set ? 'ok' : r.required ? 'bad' : 'neutral'}>{r.set ? 'set' : r.required ? 'missing' : 'optional'}</Badge>
        </li>
      ))}
    </ul>
  );
}

export default async function ManagementPage() {
  await requireSession();
  const now = await requestNow();
  const [expenses, subs, productEnv] = await Promise.all([listExpenses(), getSubscriptions(), getProductEnvNames()]);
  const thisMonth = monthKeyUtc(now);
  const lastMonth = monthKeyUtc(now, -1);
  const rows = expenses.ok ? expenses.rows : [];
  const thisTotal = expensesForMonth(rows, thisMonth);
  const lastTotal = expensesForMonth(rows, lastMonth);
  const expected = subs ? expectedMonthRevenue(subs, PRICES, now) : null;
  const months = [...new Set(rows.map((r) => String(r.month).slice(0, 10)))].sort().reverse().slice(0, 6);

  const consoleEnv = checkEnv(process.env, CONSOLE_ENV_CHECKS);
  const productEnvRows = productEnv
    ? checkEnv(Object.fromEntries([...productEnv].map((k) => [k, 'set'])), ENV_CHECKS)
    : null;

  const links = [
    { label: 'Vercel', detail: 'deploys, env vars, logs, domains', href: 'https://vercel.com/dashboard' },
    { label: 'Supabase', detail: 'database, auth users, SQL editor', href: supabaseDashboard() },
    { label: 'Whop', detail: 'memberships, payments, payouts', href: 'https://whop.com/dashboard' },
    { label: 'Telnyx', detail: 'voice balance, numbers, call logs', href: 'https://portal.telnyx.com' },
    { label: 'Sentry', detail: 'errors', href: 'https://sentry.io' },
    { label: 'PostHog', detail: 'product + site analytics', href: readEnv('POSTHOG_UI_HOST') ?? 'https://us.posthog.com' },
    { label: 'Resend', detail: 'email sending + domains', href: 'https://resend.com/emails' },
    { label: 'Search Console', detail: 'indexing, queries', href: 'https://search.google.com/search-console' },
    { label: 'GitHub', detail: 'code, pull requests', href: 'https://github.com' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Founder" title="Management" description="Money out, the tools that run the business, and configuration health (names only, never values)." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Expenses this month" value={expenses.ok ? usd(thisTotal) : '—'} hint="entered below" />
        <Stat label="Expenses last month" value={expenses.ok ? usd(lastTotal) : '—'} />
        <Stat label="Expected revenue" value={usd(expected)} hint="this month, monthly-normalised" />
        <Stat
          label="Profit this month"
          value={expenses.ok ? usd(profit(expected, thisTotal)) : '—'}
          tone={expected != null && expenses.ok ? ((profit(expected, thisTotal) ?? 0) >= 0 ? 'ok' : 'bad') : undefined}
          hint="expected − expenses"
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel id="expenses" title="Expenses" description="One line per cost per month (hosting, voice usage, ads, tools).">
          {!expenses.ok ? (
            <Notice>{expenses.message}</Notice>
          ) : (
            <div className="space-y-4">
              <AddExpenseForm defaultMonth={thisMonth.slice(0, 7)} />
              {months.length === 0 ? (
                <Empty title="No expenses yet">Add this month’s costs to see profit in the revenue band.</Empty>
              ) : (
                months.map((m) => {
                  const lines = rows.filter((r) => String(r.month).slice(0, 10) === m);
                  return (
                    <div key={m}>
                      <div className="mb-1 flex items-baseline justify-between">
                        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-subtle">
                          {new Date(`${m}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })}
                        </p>
                        <p className="font-mono text-[12px] text-fg tnum">{usd(expensesForMonth(rows, m), 2)}</p>
                      </div>
                      <ul className="divide-y divide-line rounded-md border border-line">
                        {lines.map((l) => (
                          <li key={l.id} className="flex items-center gap-3 px-3 py-1.5 text-[13px]">
                            <span className="min-w-0 flex-1 truncate">{l.label}</span>
                            <span className="font-mono text-[12px] text-muted tnum">{usd(Number(l.amount_usd), 2)}</span>
                            <DeleteExpenseButton id={l.id} label={l.label} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </Panel>

        <Panel title="Dashboards" description="Everything else, one click away.">
          <ul className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-1">
            {links.map((l) => (
              <li key={l.label}>
                <a
                  href={l.href}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="group flex items-center gap-3 rounded-md border border-line px-3 py-2 transition-colors hover:border-line-strong hover:bg-raised"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium text-fg">{l.label}</p>
                    <p className="truncate text-[11.5px] text-subtle">{l.detail}</p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 text-subtle group-hover:text-fg" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Console env" description="This deployment (admin.growthdialer.com).">
          <EnvList rows={consoleEnv} />
        </Panel>
        <Panel title="Product env" description="Production env names on the product project, read from the hosting API (keys only).">
          {productEnvRows ? (
            <EnvList rows={productEnvRows} />
          ) : (
            <Empty title="Not connected">Set VERCEL_API_TOKEN and VERCEL_PROJECT_ID on the console project to check the product’s env names.</Empty>
          )}
        </Panel>
      </div>
      <p className={cn('text-[11.5px] text-subtle')}>Values are never read or shown; only whether a name is set.</p>
    </div>
  );
}
