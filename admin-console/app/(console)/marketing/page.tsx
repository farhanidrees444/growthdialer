import type { Metadata } from 'next';
import Link from 'next/link';
import { requireSession } from '@/lib/auth/session';
import { requestNow } from '@/lib/now';
import { readEnv } from '@/lib/env';
import { getAllUsers, getFounderDashboard } from '@/lib/data/load';
import { loadDailySeries } from '@/lib/data/kpi-load';
import { listMarketingLeads } from '@/lib/data/store';
import { parseFunnelWindow } from '@/lib/logic/funnel';
import { dayLabels, perDay, pctOf } from '@/lib/logic/kpis';
import { countBy, leadSourceLabel } from '@/lib/logic/helpers';
import { signupSource } from '@/lib/logic/metrics';
import { num, pct } from '@/lib/logic/format';
import { BarSeries, Empty, Notice, PageHeader, Panel, ShareList, Stat } from '@/components/ui';
import { FunnelPanel } from '@/components/funnel';

export const metadata: Metadata = { title: 'Marketing funnel' };

const DAY_MS = 86_400_000;

export default async function MarketingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSession();
  const windowDays = parseFunnelWindow((await searchParams).window);
  const now = await requestNow();
  const [founder, series, leads, users] = await Promise.all([
    getFounderDashboard(windowDays),
    loadDailySeries(30),
    listMarketingLeads(1000),
    getAllUsers(),
  ]);

  const signups30 = series.signups ? series.signups.reduce((a, b) => a + b, 0) : null;
  const leads30 = leads.ok ? leads.rows.filter((l) => Date.parse(l.created_at) >= now - 30 * DAY_MS) : [];
  const leadSources = countBy(leads30, (l) => leadSourceLabel(l));
  const campaigns = countBy(
    leads30.filter((l) => l.utm_campaign),
    (l) => String(l.utm_campaign).toLowerCase(),
  );
  const recentUsers = users ? users.users.filter((u) => Date.parse(u.created_at) >= now - 30 * DAY_MS) : null;
  const signupSources = recentUsers ? countBy(recentUsers, (u) => signupSource(u.user_metadata as Record<string, unknown> | undefined)) : null;
  const paid = founder.funnel?.steps.find((s) => s.key === 'paid');
  const analyticsRead = Boolean(readEnv('POSTHOG_PERSONAL_API_KEY') && readEnv('POSTHOG_PROJECT_ID'));

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Grow"
        title="Marketing funnel"
        description="Visitors → leads and signups → activation → paid. Signups and leads are real rows; visitor counts need analytics read access."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Visitors (30d)" value="—" hint={analyticsRead ? 'analytics key set; reader not built yet' : 'analytics not connected'} />
        <Stat label="Signups (30d)" value={num(signups30)} hint={series.signups ? `${perDay(series.signups)}/day` : 'unavailable'} spark={series.signups} />
        <Stat label="Website leads (30d)" value={leads.ok ? num(leads30.length) : '—'} hint={leads.ok ? 'contact-sales + demo forms' : 'table missing'} href="/acquisition#leads" />
        <Stat
          label={`Signup → paid (${windowDays}d)`}
          value={pct(paid ? pctOf(paid.count, founder.funnel?.signups) : null)}
          hint={paid ? `${paid.count} of ${founder.funnel?.signups} signups` : 'unavailable'}
        />
      </div>

      {!analyticsRead && (
        <Notice tone="info">
          Visitor counts are blank on purpose: the console shows only real numbers. Add POSTHOG_PERSONAL_API_KEY and POSTHOG_PROJECT_ID to
          the console project when you want visitors per day here.
        </Notice>
      )}

      <FunnelPanel funnel={founder.funnel} windowDays={windowDays} basePath="/marketing" capped={founder.funnelCapped} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Signups per day" description="New accounts per UTC day, last 30 days.">
          {series.signups ? <BarSeries values={series.signups} labels={dayLabels(30, now)} label="Signups per day" tone="info" /> : <Empty title="Unavailable" />}
        </Panel>
        <Panel title="Signups by source" description="First-touch UTM stored at signup, last 30 days.">
          {!signupSources ? (
            <Empty title="Unavailable" />
          ) : signupSources.length === 0 ? (
            <Empty title="No signups in 30 days" />
          ) : (
            <ShareList rows={signupSources.slice(0, 10)} unit="signups" />
          )}
        </Panel>
        <Panel title="Website leads by source" description="utm_source / medium, else referrer, else direct.">
          {!leads.ok ? (
            <Notice>{leads.message}</Notice>
          ) : leadSources.length === 0 ? (
            <Empty title="No website leads in 30 days">Tag links with ?utm_source=…&utm_medium=… to see where leads come from.</Empty>
          ) : (
            <div className="space-y-5">
              <ShareList rows={leadSources.slice(0, 10)} unit="leads" />
              {campaigns.length > 0 && (
                <div>
                  <p className="mb-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-subtle">By campaign</p>
                  <ShareList rows={campaigns.slice(0, 8)} unit="leads" />
                </div>
              )}
            </div>
          )}
        </Panel>
      </div>

      <p className="text-[12px] text-subtle">
        Per-account source and activation step: <Link href="/acquisition" className="text-accent-text hover:underline">Acquisition</Link>.
      </p>
    </div>
  );
}
