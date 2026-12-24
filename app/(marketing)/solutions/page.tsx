import type { Metadata } from 'next';
import { JsonLd } from '@/components/marketing/v2/JsonLd';
import { Band, EndBand, LinkList, Site, Top } from '@/components/marketing/site/Site';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import { MARKETING_SITE } from '@/lib/marketing/navigation';
import { SOLUTION_PAGES } from '@/lib/marketing/solutions';

const URL = `${MARKETING_SITE}/solutions`;

export const metadata: Metadata = withShareMeta({
  title: { absolute: 'GrowthDialer Solutions for Sales Teams' },
  description:
    'How GrowthDialer fits SDR teams, account executives, revenue operations, agencies and larger sales floors: the problems it removes and what each team gets.',
  alternates: { canonical: URL },
});

export default function SolutionsHubPage() {
  const solutions = Object.values(SOLUTION_PAGES);
  return (
    <Site>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: 'GrowthDialer solutions',
          description: 'How GrowthDialer fits each kind of sales team.',
          url: URL,
          mainEntity: {
            '@type': 'ItemList',
            itemListElement: solutions.map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: s.team, url: `${MARKETING_SITE}/solutions/${s.slug}` })),
          },
        }}
      />
      <Top trail={[{ name: 'Solutions', path: '/solutions' }]} title="Who is on the phone in your company?" lede="A rep with 200 names to call needs something different from a founder with ten. Find yours." />
      <Band>
        <LinkList items={solutions.map((s) => ({ title: s.team, body: s.short, href: `/solutions/${s.slug}` }))} />
      </Band>
      <EndBand second={{ label: 'Compare dialers', href: '/compare' }} />
    </Site>
  );
}
