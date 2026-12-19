import Link from 'next/link';
import { BarChart3, Eye, Inbox, Megaphone, UserPlus } from 'lucide-react';
import { SectionCard } from '@/components/ui/section-card';
import { StatTile } from '@/components/ui/stat-tile';
import { FunnelCard } from '@/components/admin/funnel-card';
import { AdminPage, DayBars, EmptyState, ShareList, TableNotice } from '@/components/admin/ui';
import { requestNow, requireAdminPage } from '@/lib/admin/guard';
import { getFounderDashboard } from '@/lib/admin/load';
import { loadDailySeries } from '@/lib/admin/kpi-load';
import { listMarketingLeads } from '@/lib/admin/store';
import { parseFunnelWindow } from '@/lib/admin/funnel';
import { dayLabels, perDay, pctOf } from '@/lib/admin/kpis';
import { countBy, leadSourceLabel } from '@/lib/admin/helpers';
import { num, pct } from '@/lib/admin/format';

export const metadata = { title: 'Marketing funnel' };

const DAY_MS = 86_400_000;

export default async function MarketingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminPage();
  const windowDays = parseFunnelWindow((await searchParams).window);
  const now = await requestNow();
  const [founder, series, leads] = await Promise.all([getFounderDashboard(windowDays), loadDailySeries(30), listMarketingLeads(1000)]);

  const signups30 = series.signups ? series.signups.reduce((a, b) => a + b, 0) : null;
  const leads30 = leads.ok ? leads.rows.filter((l) => Date.parse(l.created_at) >= now - 30 * DAY_MS) : [];
  const bySource = countBy(leads30, (l) => leadSourceLabel(l));
  const byCampaign = countBy(
    leads30.filter((l) => l.utm_campaign),
    (l) => String(l.utm_campaign).toLowerCase(),
  );
  const paidStep = founder.funnel?.steps.find((s) => s.key === 'paid');
  const posthogCapture = Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY || process.env.POSTHOG_KEY);
  const posthogRead = Boolean(process.env.POSTHOG_PERSONAL_API_KEY && process.env.POSTHOG_PROJECT_ID);

  return (
    <AdminPage
      title="Marketing funnel"
      icon={Megaphone}
      description="Visitors → website leads and signups → activation → paid. Signups and leads are real rows; visitors need analytics read access."
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Visitors (30d)" value="—" icon={Eye} hint={posthogRead ? 'read API configured, not wired yet' : 'connect analytics'} />
        <StatTile label="Signups (30d)" value={num(signups30)} icon={UserPlus} hint={signups30 != null ? `${perDay(series.signups ?? [])}/day` : 'unavailable'} />
        <StatTile
          label="Website leads (30d)"
          value={leads.ok ? num(leads30.length) : '—'}
          icon={Inbox}
          hint={leads.ok ? 'contact-sales + demo forms' : 'table missing'}
          href="/admin/acquisition#leads"
        />
        <StatTile
          label={`Signup → paid (${windowDays}d)`}
          value={pct(paidStep ? pctOf(paidStep.count, founder.funnel?.signups) : null)}
          icon={BarChart3}
          hint={paidStep ? `${paidStep.count} of ${founder.funnel?.signups} signups` : 'unavailable'}
        />
      </div>

      <SectionCard title="Visitors" icon={Eye} description="Top of the funnel.">
        <EmptyState icon={Eye} title="Connect analytics to see visitors">
          {posthogCapture ? (
            <>
              PostHog capture is on for the site, but this panel cannot read it yet. Add <code>POSTHOG_PERSONAL_API_KEY</code> (read-only
              personal key) and <code>POSTHOG_PROJECT_ID</code> in Vercel to show visitors per day and visitor → signup conversion.
            </>
          ) : (
            <>
              No analytics is configured (GA4 / PostHog not set). Set <code>NEXT_PUBLIC_POSTHOG_KEY</code> to start capturing visits, then{' '}
              <code>POSTHOG_PERSONAL_API_KEY</code> + <code>POSTHOG_PROJECT_ID</code> so this panel can read them.
            </>
          )}
        </EmptyState>
      </SectionCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Signups by day" icon={UserPlus} description="New accounts per UTC day, last 30 days.">
          {series.signups ? (
            <DayBars values={series.signups} labels={dayLabels(30, now)} unit="signups" />
          ) : (
            <p className="text-[13px] text-gd-fg-subtle">Users could not be read.</p>
          )}
        </SectionCard>

        <SectionCard
          title="Website leads by source"
          icon={Inbox}
          description="Last 30 days. utm_source / utm_medium, else referrer host, else direct."
        >
          {!leads.ok ? (
            <TableNotice message={leads.message} />
          ) : bySource.length === 0 ? (
            <EmptyState title="No website leads in 30 days">
              Leads arrive from the contact-sales and demo forms. Tag links with <code>?utm_source=…&amp;utm_medium=…</code> to see where they
              come from.
            </EmptyState>
          ) : (
            <div className="space-y-5">
              <ShareList rows={bySource.slice(0, 10)} unit="leads" />
              {byCampaign.length > 0 && (
                <div>
                  <p className="mb-2 text-[11.5px] font-medium uppercase tracking-wide text-gd-fg-subtle">By campaign</p>
                  <ShareList rows={byCampaign.slice(0, 8)} unit="leads" />
                </div>
              )}
            </div>
          )}
        </SectionCard>
      </div>

      <FunnelCard funnel={founder.funnel} windowDays={windowDays} capped={founder.funnelCapped} basePath="/admin/marketing" />

      <p className="text-[12px] text-gd-fg-subtle">
        Signup source per account is listed on <Link href="/admin/acquisition" className="underline hover:text-gd-fg">Acquisition</Link>{' '}
        (first-touch UTM when the signup stored it).
      </p>
    </AdminPage>
  );
}
