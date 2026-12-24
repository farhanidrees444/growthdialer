import type { Metadata } from 'next';
import { Band, EndBand, LinkList, Site, Top } from '@/components/marketing/site/Site';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import { MARKETING_SITE } from '@/lib/marketing/navigation';

export const metadata: Metadata = withShareMeta({
  title: 'Guides: how to call better',
  description:
    'Practical guides for power dialing, parallel dial strategy, clean call records, and calling compliance with GrowthDialer.',
  alternates: { canonical: `${MARKETING_SITE}/guides` },
});

export default function GuidesPage() {
  return (
    <Site>
      <Top cta={false} title="Get better at the phone" lede="Long reads on how dialers work, what the rules are and how to choose. Written by the people who build one." />
      <Band>
        <LinkList items={[
          { title: 'Is this cold call allowed?', body: 'Calling hours, do-not-call lists and recording notices in the US, the UK and Australia.', href: '/blog/cold-call-compliance-check' },
          { title: 'Parallel or power dialer?', body: 'Which one fits your list, and when it makes sense to switch.', href: '/blog/parallel-dialer-vs-power-dialer' },
          { title: 'How parallel dialing works', body: 'What happens on each line, from the first ring to the person who picks up.', href: '/blog/how-parallel-dialing-works' },
          { title: 'What moves pick-up rates', body: 'Number reputation, timing, local numbers and list quality.', href: '/blog/cold-calling-connect-rates-2027' },
          { title: 'Seven sales dialers compared', body: 'Prices and features from each one’s own pages.', href: '/blog/best-ai-sales-dialer-2026' },
        ]} />
      </Band>
      <EndBand second={{ label: 'All articles', href: '/blog' }} />
    </Site>
  );
}
