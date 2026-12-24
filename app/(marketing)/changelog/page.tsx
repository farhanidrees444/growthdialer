import type { Metadata } from 'next';
import { JsonLd } from '@/components/marketing/v2/JsonLd';
import { Band, EndBand, Site, Top } from '@/components/marketing/site/Site';
import { CHANGELOG } from '@/lib/marketing/changelog-data';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import { MARKETING_SITE } from '@/lib/marketing/navigation';

export const metadata: Metadata = withShareMeta({
  title: 'Changelog: what is new',
  description:
    'What changed in GrowthDialer: dialing, call notes, incoming calls and teams.',
  alternates: { canonical: `${MARKETING_SITE}/changelog` },
});

const day = (date: string) => new Date(date).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

export default function ChangelogPage() {
  return (
    <Site>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'WebPage', name: 'GrowthDialer changelog', url: `${MARKETING_SITE}/changelog` }} />
      <Top cta={false} title="What is new" lede="The changes you can notice, newest first." second={{ label: 'What is next', href: '/roadmap' }} />
      <Band>
        <ol className="gd-log">
          {CHANGELOG.map((e) => (
            <li key={e.date}>
              <time dateTime={e.date}>{day(e.date)}</time>
              <div><h2>{e.title}</h2><p>{e.summary}</p><ul>{e.items.map((x) => <li key={x}>{x}</li>)}</ul></div>
            </li>
          ))}
        </ol>
      </Band>
      <EndBand second={{ label: 'See the roadmap', href: '/roadmap' }} />
    </Site>
  );
}
