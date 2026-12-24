import type { Metadata } from 'next';
import { JsonLd } from '@/components/marketing/v2/JsonLd';
import { Band, EndBand, Site, Ticks, Top } from '@/components/marketing/site/Site';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import { MARKETING_SITE } from '@/lib/marketing/navigation';

export const metadata: Metadata = withShareMeta({
  title: { absolute: 'Careers at GrowthDialer' },
  description:
    'A small remote team building a sales dialer. We look for an engineer and a first account executive.',
  alternates: { canonical: `${MARKETING_SITE}/careers` },
});

const ROLES = [
  {
    title: 'Full-stack engineer',
    place: 'Remote, full-time',
    body: 'Next.js, Postgres and live phone calls in a browser. You take a feature from a sketch to a rep using it, often in the same week.',
    first: ['Own features from design to production, bugs included', 'Sit in on real calls every month', 'Write code someone else can fix at night'],
  },
  {
    title: 'First account executive',
    place: 'Remote, full-time',
    body: 'You sell with the product itself, on the phone. What you hear from buyers decides what we build next.',
    first: ['Say “that is not built yet” when it is not', 'Run trials on the customer’s own list instead of a slide deck', 'Bring what you hear back to the team every week'],
  },
];

export default function CareersPage() {
  return (
    <Site>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'WebPage', name: 'Careers at GrowthDialer', url: `${MARKETING_SITE}/careers` }} />
      <Top cta={false} title="Build the tool salespeople keep open all day" lede="We are a small remote team. What you make on Monday can be on someone’s call by Friday." />
      <Band title="Who we are looking for">
        <div className="gd-pick gd-pick-line">
          {ROLES.map((r) => (
            <div key={r.title}>
              <h3>{r.title}</h3>
              <p className="!mt-2 !text-[.9375rem]">{r.place}</p>
              <p>{r.body}</p>
              <div className="mt-6"><Ticks items={r.first} /></div>
              <a href={`mailto:hello@growthdialer.com?subject=${encodeURIComponent(r.title)}`} className="gd-btn mt-7" data-kind="brand">Write to us about it</a>
            </div>
          ))}
        </div>
      </Band>
      <Band tone="soft">
        <div className="gd-two">
          <h2>Is it for you?</h2>
          <div>
            <p className="gd-body !mt-0">Probably, if you like talking to the people who use your work and you would rather ship something small today than plan something big.</p>
            <p className="gd-body">Probably not, if you need a big team and a manual around you. We are still writing ours.</p>
            <p className="gd-body">No fitting role here? Tell us in two paragraphs what you would build: <a className="gd-link" href="mailto:hello@growthdialer.com">hello@growthdialer.com</a></p>
          </div>
        </div>
      </Band>
      <EndBand title="See what you would be working on." second={{ label: 'About us', href: '/about' }} />
    </Site>
  );
}
