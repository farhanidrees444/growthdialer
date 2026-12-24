import type { Metadata } from 'next';
import { JsonLd } from '@/components/marketing/v2/JsonLd';
import { PowerList } from '@/components/marketing/home/Visuals';
import { Band, EndBand, LinkList, Points, Site, Top } from '@/components/marketing/site/Site';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import { MARKETING_SITE } from '@/lib/marketing/navigation';

export const metadata: Metadata = withShareMeta({
  title: { absolute: 'Who GrowthDialer is for' },
  description:
    'Who GrowthDialer is built for: sales reps, founders, and agencies who live on the phone. No invented testimonials. See if it fits and join early.',
  alternates: { canonical: `${MARKETING_SITE}/customers` },
});

export default function CustomersPage() {
  return (
    <Site>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Who GrowthDialer is for', description: 'Who GrowthDialer is built for and how sales teams use it.', url: `${MARKETING_SITE}/customers` }} />
      <Top
        title="Made for people who still pick up the phone"
        lede="We are new, so there is no wall of logos here. This is who we build for. Customer stories will follow when real teams want to tell them."
        visual={<PowerList />}
      />
      <Band title="Who gets the most out of it">
        <Points items={[
          { title: 'Sales reps', body: 'You have a list and a number to hit. The dialer keeps the next person ringing while you save the last call with one press.' },
          { title: 'Founders who sell', body: 'You are the whole sales team. One seat, one tool, and nothing to log at eleven at night.' },
          { title: 'Agencies', body: 'You call for several clients. Each has their own list, and their calls leave as a file for the weekly report.' },
        ]} />
      </Band>
      <Band tone="soft">
        <div className="gd-two">
          <h2>Be one of the first</h2>
          <div>
            <p className="gd-body !mt-0">Early teams talk directly to the people who build GrowthDialer. Tell us what slows you down on a call day and you will often see it change.</p>
            <p className="gd-body">If you like where it goes, we would be glad to tell your story here, with your numbers and your name on it.</p>
          </div>
        </div>
      </Band>
      <Band tight title="Find your team">
        <LinkList items={[
          { title: 'SDR teams', body: 'More conversations from the same list.', href: '/solutions/sdr-teams' },
          { title: 'Agencies', body: 'A separate list for every client.', href: '/solutions/agencies' },
          { title: 'All teams', body: 'Account executives, revenue operations and larger teams.', href: '/solutions' },
        ]} />
      </Band>
      <EndBand second={{ label: 'Talk to us', href: '/contact-sales' }} />
    </Site>
  );
}
