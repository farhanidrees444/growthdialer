import type { Metadata } from 'next';
import { JsonLd } from '@/components/marketing/v2/JsonLd';
import { DialerDemo } from '@/components/marketing/home/DialerDemo';
import { CallRecord, PowerList } from '@/components/marketing/home/Visuals';
import { CsvMatch, RepReport } from '@/components/marketing/site/Pictures';
import { Band, EndBand, Feature, Questions, Site, Top } from '@/components/marketing/site/Site';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import { MARKETING_SITE } from '@/lib/marketing/navigation';

export const metadata: Metadata = withShareMeta({
  title: { absolute: 'Try the GrowthDialer demo: call five people at once' },
  description:
    'Play with the parallel dialer in your browser. No sign-up and no real calls: five lines ring, one person picks up, and the notes write themselves.',
  alternates: { canonical: `${MARKETING_SITE}/demo` },
  openGraph: {
    title: 'Try the GrowthDialer demo',
    description: 'Five lines ring, one person picks up, and the notes write themselves. No sign-up.',
    url: `${MARKETING_SITE}/demo`,
  },
});

const FAQS = [
  { q: 'Does the demo call real people?', a: 'No. The people, companies and conversations are made up and nothing is dialed. It shows how a round of calls feels.' },
  { q: 'Is this how the product looks?', a: 'The demo follows the parallel dialer in the app: ringing lines on the left, the person who picks up on the right, and the result saved with one press.' },
  { q: 'Is the parallel dialer in the free trial?', a: 'The trial has the power dialer, which calls one person after another. Five lines at once start with the Pro plan.' },
  { q: 'Can someone show me around?', a: 'Yes. Choose “A walkthrough” on the contact page and we will find a time.' },
] as const;

export default function DemoPage() {
  return (
    <Site>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'WebPage', name: 'GrowthDialer demo', description: 'A parallel dialer you can try in the browser.', url: `${MARKETING_SITE}/demo` }} />
      <Top stage cta={false} fine="Made-up people. Nothing is really dialed." title="Go on, pick a call" lede="Five lines are ringing. Wait for someone to answer, say how it went, and see what is saved." />
      <div className="gd-stage-wrap"><div className="gd-wrap"><DialerDemo /></div></div>
      <Band title="What happens around that call">
        <Feature title="Before: your list goes in" body="Upload a CSV. Columns are matched to names, companies and numbers, and numbers that cannot be dialed are set aside." plan="Every plan" visual={<CsvMatch />} />
        <Feature flip title="During: the list keeps moving" body="Calling one at a time? The power dialer does the same thing on one line, so there is always a next person." plan="Every plan, and the free trial" visual={<PowerList />} />
        <Feature title="After: the notes are there" body="The recording, the transcript, a summary and the next step sit on the lead when you come back to it." plan="Growth and Pro" visual={<CallRecord />} />
        <Feature flip title="On Friday: you see the week" body="Calls, pickups and talk time for each person, and the hours when people answer." plan="Every plan" visual={<RepReport />} />
      </Band>
      <Questions title="About the demo" items={FAQS} />
      <EndBand title="Now try it with your own list." second={{ label: 'Ask for a walkthrough', href: '/contact-sales?intent=demo' }} />
    </Site>
  );
}
