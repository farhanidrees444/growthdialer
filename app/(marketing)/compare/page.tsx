import type { Metadata } from 'next';
import { JsonLd } from '@/components/marketing/v2/JsonLd';
import { Band, EndBand, LinkList, Site, Top } from '@/components/marketing/site/Site';
import { MARKETING_SITE } from '@/lib/marketing/navigation';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import {
  COMPETITOR_CATEGORY_LABELS,
  FACTS_CHECKED,
  OUR_FACTS,
  PSEO_COMPETITORS,
  comparePath,
  getCompetitorBySlug,
  type CompetitorCategory,
} from '@/lib/marketing/pseo-competitors';

const URL = `${MARKETING_SITE}/compare`;

export const metadata: Metadata = withShareMeta({
  title: { absolute: 'Compare sales dialers: prices and features | GrowthDialer' },
  description:
    `GrowthDialer next to Nooks, Orum, Kixie, PhoneBurner, Aircall and other dialers. Prices and features read from each one's own pricing page on ${FACTS_CHECKED}.`,
  alternates: { canonical: URL },
});

/** Closest alternatives first. */
const ORDER: CompetitorCategory[] = ['parallel-dialer', 'power-dialer', 'voip', 'conversation-intelligence', 'email'];
const PRICE_TABLE = ['nooks', 'orum', 'kixie', 'phoneburner', 'close', 'mojo', 'aircall'].map((s) => getCompetitorBySlug(s)!);

export default function CompareHubPage() {
  return (
    <Site>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: 'GrowthDialer comparisons',
          description: 'Side-by-side comparisons of GrowthDialer with other sales dialers.',
          url: URL,
          mainEntity: {
            '@type': 'ItemList',
            itemListElement: PSEO_COMPETITORS.map((c, i) => ({
              '@type': 'ListItem',
              position: i + 1,
              name: `GrowthDialer vs ${c.name}`,
              url: `${MARKETING_SITE}${comparePath(c.slug)}`,
            })),
          },
        }}
      />
      <Top
        trail={[{ name: 'Compare', path: '/compare' }]}
        title="Pick the right dialer, even if it is not ours"
        lede={`We read the pricing page of ${PSEO_COMPETITORS.length} tools and wrote down what each one says. Every comparison tells you when the other tool is the better choice.`}
        cta={false}
        fine={`Last read on ${FACTS_CHECKED}`}
      />

      <Band title="What a dialer costs" lede="The price for one person, from each pricing page. Some tools also have a smallest team size.">
        <table className="gd-facts">
          <thead><tr><th scope="col">Dialer</th><th scope="col">Price for one person</th><th scope="col">Free trial</th></tr></thead>
          <tbody>
            <tr><th scope="row">GrowthDialer</th><td data-us>{OUR_FACTS.price}. Several lines at once: {OUR_FACTS.lines.toLowerCase().replace('on pro', 'on Pro')}</td><td data-us>{OUR_FACTS.trial}</td></tr>
            {PRICE_TABLE.map((c) => (
              <tr key={c.slug}><th scope="row"><a href={comparePath(c.slug)} className="underline underline-offset-4">{c.name}</a></th><td>{c.facts.price}{c.facts.seats && <small className="block text-[#565664]">Smallest start: {c.facts.seats}</small>}</td><td>{c.facts.trial ?? 'Not mentioned'}</td></tr>
            ))}
          </tbody>
        </table>
      </Band>

      {ORDER.map((category, i) => (
        <Band key={category} tight tone={i % 2 === 0 ? 'soft' : undefined} title={COMPETITOR_CATEGORY_LABELS[category]}>
          <LinkList items={PSEO_COMPETITORS.filter((c) => c.category === category).map((c) => ({ title: c.name, body: c.about, href: comparePath(c.slug) }))} />
        </Band>
      ))}

      <EndBand title="The best comparison is your own list." second={{ label: 'See the prices', href: '/pricing' }} />
    </Site>
  );
}
