import { JsonLd } from '@/components/marketing/v2/JsonLd';
import { CallRecord, PowerList } from '@/components/marketing/home/Visuals';
import { CsvMatch, RepReport } from '@/components/marketing/site/Pictures';
import { Band, EndBand, LinkList, Points, Site, Ticks, Top } from '@/components/marketing/site/Site';
import { MARKETING_SITE } from '@/lib/marketing/navigation';
import { SOLUTION_PAGES } from '@/lib/marketing/solutions';

export type SolutionPageData = {
  slug: string;
  /** Who it is for: "SDR teams" */
  team: string;
  /** One line on the solutions page */
  short: string;
  title: string;
  description: string;
  picture: 'list' | 'record' | 'report' | 'csv';
  points: { title: string; body: string }[];
  gets: string[];
  end: string;
  /** Larger teams start with a talk, not a trial. */
  talk?: boolean;
};

const PICTURES = { list: <PowerList />, record: <CallRecord />, report: <RepReport />, csv: <CsvMatch /> };

export function SolutionPage({ data }: { data: SolutionPageData }) {
  const path = `/solutions/${data.slug}`;
  return (
    <Site>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: `GrowthDialer for ${data.team}`,
          description: data.description,
          url: `${MARKETING_SITE}${path}`,
          isPartOf: { '@type': 'WebSite', name: 'GrowthDialer', url: MARKETING_SITE },
        }}
      />
      <Top
        trail={[{ name: 'Solutions', path: '/solutions' }, { name: data.team, path }]}
        title={data.title}
        lede={data.description}
        visual={PICTURES[data.picture]}
        cta={!data.talk}
        second={data.talk ? { label: 'Talk to us', href: '/contact-sales' } : undefined}
      />
      <Band title="What changes for you"><Points items={data.points} /></Band>
      <Band tone="soft">
        <div className="gd-two"><h2>What you get on the first day</h2><Ticks items={data.gets} /></div>
      </Band>
      <Band tight title="Other teams">
        <LinkList items={Object.values(SOLUTION_PAGES).filter((s) => s.slug !== data.slug).map((s) => ({ title: s.team, body: s.short, href: `/solutions/${s.slug}` }))} />
      </Band>
      <EndBand title={data.end} cta={!data.talk} second={data.talk ? { label: 'Talk to us', href: '/contact-sales' } : { label: 'See the prices', href: '/pricing' }} />
    </Site>
  );
}
