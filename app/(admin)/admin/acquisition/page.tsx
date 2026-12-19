import Link from 'next/link';
import { Inbox, Target, UserPlus } from 'lucide-react';
import { SectionCard } from '@/components/ui/section-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { LeadInbox } from '@/components/admin/lead-inbox';
import { AdminPage, EmptyState, TableNotice, td, th } from '@/components/admin/ui';
import { requestNow, requireAdminPage } from '@/lib/admin/guard';
import { getAllUsers, getSubscriptions } from '@/lib/admin/load';
import { listMarketingLeads } from '@/lib/admin/store';
import { planSummary } from '@/lib/admin/customers';
import { signupSource, type SubscriptionRow } from '@/lib/admin/metrics';
import { LEAD_STATUSES, countBy } from '@/lib/admin/helpers';
import { shortDate } from '@/lib/admin/format';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Acquisition' };

const SIGNUP_ROWS = 100;

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function AcquisitionPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminPage();
  const sp = await searchParams;
  const statusFilter = first(sp.status);
  const openLead = first(sp.lead) ?? null;
  const now = await requestNow();

  const [usersRes, subs, leads] = await Promise.all([getAllUsers(), getSubscriptions(), listMarketingLeads(500)]);
  const subByUser = new Map<string, SubscriptionRow>((subs ?? []).map((s) => [s.user_id, s]));

  const signups = usersRes
    ? [...usersRes.users].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, SIGNUP_ROWS)
    : null;
  const withSource = signups?.filter((u) => signupSource(u.user_metadata as Record<string, unknown>) !== 'unknown').length ?? 0;

  const allLeads = leads.ok ? leads.rows : [];
  const statusCounts = new Map(countBy(allLeads, (l) => l.status ?? 'new').map((r) => [r.label, r.count]));
  const shownLeads = statusFilter ? allLeads.filter((l) => (l.status ?? 'new') === statusFilter) : allLeads;

  return (
    <AdminPage
      title="Acquisition"
      icon={Target}
      description="Every new account and every website lead, with where they came from."
    >
      <SectionCard
        id="leads"
        title="Website leads inbox"
        icon={Inbox}
        description="Contact-sales and demo requests from the marketing site. Set a status and keep notes as you work them."
        className="scroll-mt-28"
        actions={
          leads.ok && allLeads.length > 0 ? (
            <div className="hidden flex-wrap items-center gap-1 md:flex" role="group" aria-label="Filter by status">
              <Link
                href="/admin/acquisition#leads"
                className={cn('rounded-full px-2 py-0.5 text-[12px]', !statusFilter ? 'bg-gd-raised text-gd-fg' : 'text-gd-fg-subtle hover:text-gd-fg')}
              >
                All {allLeads.length}
              </Link>
              {LEAD_STATUSES.map((s) => (
                <Link
                  key={s}
                  href={`/admin/acquisition?status=${s}#leads`}
                  className={cn('rounded-full px-2 py-0.5 text-[12px]', statusFilter === s ? 'bg-gd-raised text-gd-fg' : 'text-gd-fg-subtle hover:text-gd-fg')}
                >
                  {s} {statusCounts.get(s) ?? 0}
                </Link>
              ))}
            </div>
          ) : null
        }
        flush
      >
        {!leads.ok ? (
          <div className="p-4">
            <TableNotice message={leads.message} />
          </div>
        ) : shownLeads.length === 0 ? (
          <div className="p-4">
            <EmptyState title={statusFilter ? `No leads marked “${statusFilter}”` : 'No website leads yet'}>
              Leads land here when someone submits the contact-sales or demo form on growthdialer.com.
            </EmptyState>
          </div>
        ) : (
          <LeadInbox leads={shownLeads} openId={openLead} />
        )}
      </SectionCard>

      <SectionCard
        title="Signups"
        icon={UserPlus}
        description={`The ${SIGNUP_ROWS} newest accounts. ${signups ? `${withSource} of ${signups.length} have a stored source (first-touch UTM saved at signup).` : ''}`}
        flush
      >
        {!signups ? (
          <div className="p-4">
            <TableNotice message="Users could not be read. Check SUPABASE_SERVICE_ROLE_KEY." />
          </div>
        ) : signups.length === 0 ? (
          <p className="px-4 py-4 text-[13px] text-gd-fg-subtle">No signups yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead className="border-b border-gd-line">
                <tr>
                  <th className={th}>Email</th>
                  <th className={th}>Signed up</th>
                  <th className={th}>Source / UTM</th>
                  <th className={th}>Method</th>
                  <th className={th}>Plan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gd-line">
                {signups.map((u) => {
                  const plan = planSummary(subByUser.get(u.id), now);
                  const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
                  const campaign = typeof meta.utm_campaign === 'string' ? meta.utm_campaign : typeof meta.first_utm_campaign === 'string' ? meta.first_utm_campaign : null;
                  const provider = (u.app_metadata as Record<string, unknown> | undefined)?.provider;
                  return (
                    <tr key={u.id} className="hover:bg-gd-hover">
                      <td className={td}>
                        <Link href={`/admin/customers/${u.id}`} className="text-gd-fg hover:underline">
                          {u.email ?? '(no email)'}
                        </Link>
                      </td>
                      <td className={cn(td, 'whitespace-nowrap tabular-nums')}>{shortDate(u.created_at)}</td>
                      <td className={td}>
                        {signupSource(meta)}
                        {campaign && <span className="ml-1.5 text-[11.5px] text-gd-fg-subtle">· {campaign}</span>}
                      </td>
                      <td className={td}>{typeof provider === 'string' ? provider : 'email'}</td>
                      <td className={td}>
                        <StatusBadge tone={plan.tone}>{plan.label}</StatusBadge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

    </AdminPage>
  );
}
