import { CheckCircle2, CircleDashed, ExternalLink, KeyRound, Link2, Receipt, Settings2, ShieldCheck, XCircle } from 'lucide-react';
import { SectionCard } from '@/components/ui/section-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { AddExpenseForm, DeleteExpenseButton } from '@/components/admin/expenses-client';
import { AdminPage, TableNotice, td, th } from '@/components/admin/ui';
import { requestNow, requireAdminPage } from '@/lib/admin/guard';
import { platformAdminEmailList } from '@/lib/auth/platform-admin';
import { checkEnv } from '@/lib/admin/helpers';
import { listExpenses } from '@/lib/admin/store';
import { expensesForMonth, monthKeyUtc } from '@/lib/admin/kpis';
import { usd } from '@/lib/admin/format';
import { ADMIN_MIGRATION } from '@/lib/admin/db';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Management' };

function supabaseDashboard(): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const ref = url.match(/^https:\/\/([a-z0-9]+)\.supabase\.co/i)?.[1];
  return ref ? `https://supabase.com/dashboard/project/${ref}` : 'https://supabase.com/dashboard/projects';
}

export default async function ManagementPage() {
  const admin = await requireAdminPage();
  const now = await requestNow();
  const admins = platformAdminEmailList();
  const env = checkEnv(process.env as Record<string, string | undefined>);
  const missingRequired = env.filter((e) => e.required && !e.set);
  const expenses = await listExpenses();
  const thisMonth = monthKeyUtc(now);
  const lastMonth = monthKeyUtc(now, -1);

  const links = [
    { label: 'Vercel', detail: 'deploys, env vars, logs, domains', href: 'https://vercel.com/dashboard' },
    { label: 'Supabase', detail: 'database, auth users, SQL editor (run migrations)', href: supabaseDashboard() },
    { label: 'Whop', detail: 'memberships, payments, payouts', href: 'https://whop.com/dashboard' },
    { label: 'Telnyx', detail: 'voice balance, numbers, call logs', href: 'https://portal.telnyx.com' },
    { label: 'Sentry', detail: 'errors', href: 'https://growthdialer.sentry.io/issues/' },
    { label: 'PostHog', detail: 'product + site analytics', href: process.env.NEXT_PUBLIC_POSTHOG_UI_HOST || 'https://us.posthog.com' },
    { label: 'Resend', detail: 'email sending + domains', href: 'https://resend.com/emails' },
    { label: 'Google Search Console', detail: 'indexing, queries', href: 'https://search.google.com/search-console' },
  ];

  const groups = [...new Set(env.map((e) => e.group))];

  return (
    <AdminPage
      title="Management"
      icon={Settings2}
      description="Who can open this panel, where everything runs, which settings are in place, and monthly expenses."
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Admin access" icon={ShieldCheck} description="Read-only. Owner accounts are built in; more come from PLATFORM_ADMIN_EMAILS.">
          <ul className="space-y-1.5 text-[13px]">
            {admins.owners.map((e) => (
              <li key={e} className="flex items-center justify-between gap-2">
                <span className="truncate text-gd-fg">{e}</span>
                <span className="flex items-center gap-1.5">
                  {e === admin.email?.toLowerCase() && <StatusBadge tone="accent">you</StatusBadge>}
                  <StatusBadge tone="neutral">owner</StatusBadge>
                </span>
              </li>
            ))}
            {admins.fromEnv.map((e) => (
              <li key={e} className="flex items-center justify-between gap-2">
                <span className="truncate text-gd-fg">{e}</span>
                <span className="flex items-center gap-1.5">
                  {e === admin.email?.toLowerCase() && <StatusBadge tone="accent">you</StatusBadge>}
                  <StatusBadge tone="info">env</StatusBadge>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12px] leading-relaxed text-gd-fg-subtle">
            Open the panel at admin.growthdialer.com (or /admin on the app). Sign in with an admin email that has a confirmed address; anyone
            else gets a 404. Forgot the password? Use “Forgot password” on the sign-in page — the reset link goes to that inbox.
          </p>
        </SectionCard>

        <SectionCard title="Dashboards" icon={Link2} description="Where each part of the business runs." flush>
          <ul className="divide-y divide-gd-line">
            {links.map((l) => (
              <li key={l.label}>
                <a
                  href={l.href}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-between gap-3 px-4 py-2.5 outline-none transition-colors hover:bg-gd-hover focus-visible:shadow-[inset_var(--gd-ring)]"
                >
                  <span className="min-w-0">
                    <span className="text-[13px] font-medium text-gd-fg">{l.label}</span>
                    <span className="ml-2 text-[12px] text-gd-fg-subtle">{l.detail}</span>
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-gd-fg-subtle" aria-hidden />
                </a>
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>

      <SectionCard
        title="Environment checklist"
        icon={KeyRound}
        description="Names only — values are never read into this page. Set missing ones in Vercel → Settings → Environment Variables, then redeploy."
        actions={
          missingRequired.length > 0 ? (
            <StatusBadge tone="danger">{missingRequired.length} required missing</StatusBadge>
          ) : (
            <StatusBadge tone="success">all required set</StatusBadge>
          )
        }
        flush
      >
        <div className="grid divide-y divide-gd-line md:grid-cols-2 md:divide-y-0">
          {groups.map((g) => (
            <div key={g} className="border-gd-line px-4 py-3 md:border-b md:odd:border-r">
              <p className="mb-2 text-[11.5px] font-medium uppercase tracking-wide text-gd-fg-subtle">{g}</p>
              <ul className="space-y-1.5">
                {env
                  .filter((e) => e.group === g)
                  .map((e) => (
                    <li key={e.name} className="flex items-start gap-2 text-[12.5px]">
                      {e.set ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gd-success" aria-label="set" />
                      ) : e.required ? (
                        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gd-danger" aria-label="missing (required)" />
                      ) : (
                        <CircleDashed className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gd-fg-subtle" aria-label="not set (optional)" />
                      )}
                      <span className="min-w-0">
                        <code className={cn('font-mono text-[12px]', e.set ? 'text-gd-fg' : 'text-gd-fg-muted')}>{e.name}</code>
                        {e.setAs && e.setAs !== e.name && <span className="text-gd-fg-subtle"> (via {e.setAs})</span>}
                        <span className="block text-[11.5px] text-gd-fg-subtle">{e.purpose}</span>
                      </span>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard
        id="expenses"
        title="Expenses"
        icon={Receipt}
        description="Monthly costs. This month’s total feeds Expenses and Profit in the revenue band."
        className="scroll-mt-28"
      >
        {!expenses.ok ? (
          <TableNotice message={expenses.message} />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-6 text-[13px]">
              <p>
                <span className="text-gd-fg-subtle">This month </span>
                <span className="font-semibold tabular-nums text-gd-fg">{usd(expensesForMonth(expenses.rows, thisMonth), 2)}</span>
              </p>
              <p>
                <span className="text-gd-fg-subtle">Last month </span>
                <span className="font-semibold tabular-nums text-gd-fg">{usd(expensesForMonth(expenses.rows, lastMonth), 2)}</span>
              </p>
            </div>
            <AddExpenseForm defaultMonth={thisMonth.slice(0, 7)} />
            {expenses.rows.length === 0 ? (
              <p className="text-[12.5px] text-gd-fg-subtle">No expenses yet. Add hosting, voice usage, tools and ads to see profit.</p>
            ) : (
              <div className="overflow-x-auto rounded-gd-md border border-gd-line">
                <table className="w-full min-w-[480px]">
                  <thead className="border-b border-gd-line">
                    <tr>
                      <th className={th}>Month</th>
                      <th className={th}>Label</th>
                      <th className={cn(th, 'text-right')}>Amount</th>
                      <th className={th}>
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gd-line">
                    {expenses.rows.slice(0, 60).map((e) => (
                      <tr key={e.id}>
                        <td className={cn(td, 'tabular-nums')}>{String(e.month).slice(0, 7)}</td>
                        <td className={cn(td, 'text-gd-fg')}>{e.label}</td>
                        <td className={cn(td, 'text-right tabular-nums')}>{usd(Number(e.amount_usd), 2)}</td>
                        <td className={cn(td, 'w-10 text-right')}>
                          <DeleteExpenseButton id={e.id} label={e.label} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </SectionCard>

      <p className="text-[12px] text-gd-fg-subtle">
        Admin tables come from migration <code>{ADMIN_MIGRATION}</code>. Run it once in the Supabase SQL editor; until then the knowledge base,
        reminders, expenses and lead notes show a hint instead of data.
      </p>
    </AdminPage>
  );
}
