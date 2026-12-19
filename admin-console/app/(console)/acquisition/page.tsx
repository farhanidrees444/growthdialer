import type { Metadata } from 'next';
import Link from 'next/link';
import { requireSession } from '@/lib/auth/session';
import { requestNow } from '@/lib/now';
import { getAllUsers, getSubscriptions } from '@/lib/data/load';
import { listMarketingLeads } from '@/lib/data/store';
import { planSummary } from '@/lib/data/customers';
import { signupSource, type SubscriptionRow } from '@/lib/logic/metrics';
import { LEAD_STATUSES, countBy } from '@/lib/logic/helpers';
import { shortDate } from '@/lib/logic/format';
import { cn } from '@/lib/cn';
import { Badge, Empty, Notice, PageHeader, Panel, Table, td, th, toneOf, tr } from '@/components/ui';
import { LeadInbox } from '@/components/lead-inbox';

export const metadata: Metadata = { title: 'Acquisition' };

const SIGNUP_ROWS = 100;

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function AcquisitionPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSession();
  const sp = await searchParams;
  const statusFilter = first(sp.status);
  const openLead = first(sp.lead) ?? null;
  const now = await requestNow();
  const [usersRes, subs, leads] = await Promise.all([getAllUsers(), getSubscriptions(), listMarketingLeads(500)]);

  const subByUser = new Map<string, SubscriptionRow>((subs ?? []).map((s) => [s.user_id, s]));
  const signups = usersRes ? [...usersRes.users].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, SIGNUP_ROWS) : null;
  const withSource = signups?.filter((u) => signupSource(u.user_metadata as Record<string, unknown>) !== 'unknown').length ?? 0;
  const allLeads = leads.ok ? leads.rows : [];
  const statusCounts = new Map(countBy(allLeads, (l) => l.status ?? 'new').map((r) => [r.label, r.count]));
  const shown = statusFilter ? allLeads.filter((l) => (l.status ?? 'new') === statusFilter) : allLeads;

  const filterCls = (on: boolean) =>
    cn('rounded-full border px-2.5 py-0.5 text-[12px] transition-colors', on ? 'border-accent-line bg-accent-soft text-fg' : 'border-line text-subtle hover:text-fg');

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Grow" title="Acquisition" description="Every website lead and every new account, with where they came from." />

      <Panel
        id="leads"
        title="Website leads inbox"
        description="Contact-sales and demo requests. Set a status and keep notes as you work them."
        bodyClassName="p-0"
        actions={
          leads.ok && allLeads.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter by status">
              <Link href="/acquisition#leads" className={filterCls(!statusFilter)}>
                All {allLeads.length}
              </Link>
              {LEAD_STATUSES.map((s) => (
                <Link key={s} href={`/acquisition?status=${s}#leads`} className={filterCls(statusFilter === s)}>
                  {s} {statusCounts.get(s) ?? 0}
                </Link>
              ))}
            </div>
          ) : null
        }
      >
        {!leads.ok ? (
          <div className="p-4">
            <Notice>{leads.message}</Notice>
          </div>
        ) : shown.length === 0 ? (
          <div className="p-4">
            <Empty title={statusFilter ? `No leads marked “${statusFilter}”` : 'No website leads yet'}>
              Leads land here when someone submits the contact-sales or demo form on growthdialer.com.
            </Empty>
          </div>
        ) : (
          <LeadInbox leads={shown} openId={openLead} />
        )}
      </Panel>

      <Panel
        title="Signups"
        description={`The ${SIGNUP_ROWS} newest accounts.${signups ? ` ${withSource} of ${signups.length} have a stored first-touch source.` : ''}`}
      >
        {!signups ? (
          <Notice>Users could not be read. Check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.</Notice>
        ) : signups.length === 0 ? (
          <Empty title="No signups yet" />
        ) : (
          <Table>
            <thead>
              <tr>
                <th className={th}>Email</th>
                <th className={th}>Signed up</th>
                <th className={th}>Source / UTM</th>
                <th className={th}>Method</th>
                <th className={th}>Plan</th>
              </tr>
            </thead>
            <tbody>
              {signups.map((u) => {
                const plan = planSummary(subByUser.get(u.id), now);
                const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
                const campaign =
                  typeof meta.utm_campaign === 'string' ? meta.utm_campaign : typeof meta.first_utm_campaign === 'string' ? meta.first_utm_campaign : null;
                const provider = (u.app_metadata as Record<string, unknown> | undefined)?.provider;
                return (
                  <tr key={u.id} className={tr}>
                    <td className={cn(td, 'max-w-[18rem] truncate')}>
                      <Link href={`/customers/${u.id}`} className="hover:underline">
                        {u.email ?? '(no email)'}
                      </Link>
                    </td>
                    <td className={cn(td, 'whitespace-nowrap text-muted tnum')}>{shortDate(u.created_at)}</td>
                    <td className={cn(td, 'text-muted')}>
                      {signupSource(meta)}
                      {campaign && <span className="ml-1.5 text-[11.5px] text-subtle">· {campaign}</span>}
                    </td>
                    <td className={cn(td, 'text-muted')}>{typeof provider === 'string' ? provider : 'email'}</td>
                    <td className={td}>
                      <Badge tone={toneOf(plan.tone)}>{plan.label}</Badge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Panel>
    </div>
  );
}
