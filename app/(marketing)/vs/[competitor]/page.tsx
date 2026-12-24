import type { Metadata } from 'next';
import { LIMITS } from '@/lib/v2/plan';
import { notFound } from 'next/navigation';
import { JsonLd } from '@/components/marketing/v2/JsonLd';
import { CallRecord, PowerList } from '@/components/marketing/home/Visuals';
import { Band, EndBand, Feature, LinkList, Questions, Site, Top } from '@/components/marketing/site/Site';
import {
  FACTS_CHECKED,
  comparePath,
  getAllCompetitorSlugs,
  getCompetitorBySlug,
  getFactRows,
  getRelatedCompetitors,
} from '@/lib/marketing/pseo-competitors';
import { buildVsFaqs, buildVsJsonLd, buildVsPageMetadata } from '@/lib/marketing/pseo-content';

type PageProps = {
  params: Promise<{ competitor: string }>;
};

export async function generateStaticParams() {
  return getAllCompetitorSlugs().map((competitor) => ({ competitor }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { competitor: slug } = await params;
  const competitor = getCompetitorBySlug(slug);
  if (!competitor) {
    return { title: 'Comparison Not Found', robots: { index: false } };
  }
  return buildVsPageMetadata(competitor);
}

export default async function VsCompetitorPage({ params }: PageProps) {
  const { competitor: slug } = await params;
  const competitor = getCompetitorBySlug(slug);
  if (!competitor) notFound();
  const { name } = competitor;

  return (
    <Site>
      {buildVsJsonLd(competitor).map((schema) => (
        <JsonLd key={schema['@type'] as string} data={schema} />
      ))}
      <Top
        trail={[{ name: 'Compare', path: '/compare' }, { name, path: comparePath(competitor.slug) }]}
        title={`GrowthDialer or ${name}?`}
        lede={`${competitor.about} GrowthDialer is only a dialer: it works through your list, moves past voicemails and writes up the call.`}
      />

      <Band title="Side by side" lede={`The ${name} column is what their own pricing page said on ${FACTS_CHECKED}. If their page did not answer something, the row is not here.`}>
        <table className="gd-facts">
          <thead><tr><th scope="col"><span className="sr-only">What</span></th><th scope="col" data-us>GrowthDialer</th><th scope="col">{name}</th></tr></thead>
          <tbody>
            {getFactRows(competitor).map((row) => (
              <tr key={row.key}><th scope="row">{row.label}</th><td data-us>{row.ours}</td><td>{row.theirs}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="gd-small">Source: <a href={competitor.source} target="_blank" rel="noopener noreferrer nofollow">{name} pricing page</a>. Prices and plans change, so check it before you buy. See something wrong? <a href="/contact-sales">Tell us</a> and we will fix it.</p>
      </Band>

      <Band tone="soft" title="Which one should you choose?">
        <div className="gd-pick">
          <div data-us><h3>Choose GrowthDialer if</h3><p>{competitor.ours}</p></div>
          <div><h3>Choose {name} if</h3><p>{competitor.better}</p></div>
        </div>
      </Band>

      <Band>
        <Feature
          title="A list that calls itself"
          body={`Upload your CSV and press start. One key saves how the call went and the next person rings. On Pro, up to ${LIMITS.pro.lines} phones ring at once and you talk to the person who picks up.`}
          plan={`Power dialer on every plan. Up to ${LIMITS.pro.lines} lines on Pro.`}
          visual={<PowerList />}
        />
        <Feature
          flip
          title="Notes you never type"
          body="Each recorded call comes back with a transcript, a short summary and the next step, on the lead it belongs to."
          plan="Growth and Pro"
          visual={<CallRecord />}
        />
      </Band>

      <Questions title={`Before you switch from ${name}`} items={buildVsFaqs(competitor)} />

      <Band tight title="Other comparisons">
        <LinkList items={getRelatedCompetitors(competitor).map((c) => ({ title: c.name, body: c.about, href: comparePath(c.slug) }))} />
      </Band>

      <EndBand title="Judge it on your own calls." second={{ label: 'See the prices', href: '/pricing' }} />
    </Site>
  );
}
