import type { Metadata } from 'next';
import { JsonLd } from '@/components/marketing/v2/JsonLd';
import { Band, EndBand, Site, Ticks, Top } from '@/components/marketing/site/Site';
import { BETA_TODAY, IN_PROGRESS, LIVE_TODAY, ROADMAP_NOT_LIVE } from '@/lib/marketing/honest-copy';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import { MARKETING_SITE } from '@/lib/marketing/navigation';

export const metadata: Metadata = withShareMeta({
  title: 'Roadmap: what is live and what is next',
  description:
    'GrowthDialer product roadmap: what’s live today, what’s in beta, what’s in development, and what’s planned. Labeled honestly, updated as we ship.',
  alternates: { canonical: `${MARKETING_SITE}/roadmap` },
});

export default function RoadmapPage() {
  return (
    <Site>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'WebPage', name: 'GrowthDialer roadmap', url: `${MARKETING_SITE}/roadmap` }} />
      <Top cta={false} title="What works, and what is next" lede="Buy it for the first list. If you need something from the others today, please wait or choose another tool. We will not promise dates we cannot keep." second={{ label: 'Ask for something', href: '/contact-sales' }} />
      <Band><div className="gd-two"><h2>Works today</h2><Ticks items={LIVE_TODAY} /></div></Band>
      <Band tone="soft">
        <div className="gd-two">
          <h2>Being built now</h2>
          <div>
            <ul className="gd-plain">{IN_PROGRESS.map((x) => <li key={x}>{x}</li>)}</ul>
            <h3 className="!mt-12">In the app, still being finished</h3>
            <ul className="gd-plain">{BETA_TODAY.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
        </div>
      </Band>
      <Band><div className="gd-two"><h2>Planned, not started or not ready</h2><ul className="gd-plain">{ROADMAP_NOT_LIVE.map((x) => <li key={x}>{x}</li>)}</ul></div></Band>
      <EndBand title="Try what works today." second={{ label: 'What already shipped', href: '/changelog' }} />
    </Site>
  );
}
