import type { Metadata } from 'next';
import { ArrowRight, Mail } from 'lucide-react';
import { CsvMatch } from '@/components/marketing/site/Pictures';
import { Band, EndBand, Feature, Questions, Site, Top } from '@/components/marketing/site/Site';
import { FEATURES } from '@/lib/marketing/feature-status';
import { INTEGRATION_BRANDS } from '@/lib/marketing/integration-brands';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import { MARKETING_SITE } from '@/lib/marketing/navigation';

export const metadata: Metadata = withShareMeta({
  title: 'Integrations: CSV today, CRM connections in development',
  description:
    'Move leads and calls in and out as CSV today. HubSpot, Salesforce, Slack, and Zapier connectors are in development. Join the waitlist for yours.',
  alternates: { canonical: `${MARKETING_SITE}/integrations` },
  openGraph: {
    title: 'GrowthDialer Integrations',
    description: 'CSV in and out today. CRM and automation connectors are in development, HubSpot first.',
    url: `${MARKETING_SITE}/integrations`,
    type: 'website',
  },
});

const requestHref = (subject: string) => `mailto:hello@growthdialer.com?subject=${encodeURIComponent(subject)}`;

/** Only what feature-status says is being built. */
const IN_WORK = (['hubspot', 'salesforce', 'zapier', 'slack'] as const)
  .filter((id) => FEATURES[id].status === 'dev')
  .map((id) => INTEGRATION_BRANDS.find((b) => b.id === id)!);

const WILL_DO: Record<string, string> = {
  hubspot: 'Bring in contacts and write each call back to the contact. First in line.',
  salesforce: 'Log calls on contacts and opportunities.',
  zapier: 'Start a Zap when a call ends or a meeting is booked.',
  slack: 'Post to a channel when someone books a meeting.',
};

const FAQS = [
  { q: 'Does GrowthDialer connect to my CRM today?', a: 'Not directly. You bring leads in and take leads and calls out as CSV files, which every CRM can read and write. HubSpot is the first direct connection we are building.' },
  { q: 'When will mine be ready?', a: 'We do not give dates we cannot keep. Write to us with the tool you use. We build the most requested first and write back when yours works.' },
  { q: 'Is there an API?', a: 'Not yet. A public API and webhooks are on the roadmap.' },
] as const;

export default function IntegrationsMarketingPage() {
  return (
    <Site>
      <Top title="Works with a file today. With your CRM soon." lede="GrowthDialer is where the calls happen, not another CRM. Here is what connects now and what is still being built." />
      <Band>
        <Feature
          title="CSV in, CSV out"
          body="Export a list from your CRM and upload it here. When you are done, take the leads back out with their status and notes, and the calls with their result and length."
          plan="Works today, on every plan"
          visual={<CsvMatch />}
        />
      </Band>
      <Band title="Being built now" lede="None of these work yet. Write to us and we will tell you when yours does.">
        <ul className="gd-links">
          {IN_WORK.map((b) => (
            <li key={b.id}>
              <a href={requestHref(`Tell me when ${b.name} is ready`)}>
                <b className="flex items-center gap-4"><b.Icon className="h-7 w-7 shrink-0" style={{ color: b.color }} aria-hidden="true" />{b.name}</b>
                <span>{WILL_DO[b.id]}</span>
                <ArrowRight size={18} aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
        <p className="gd-body"><a href={requestHref('Integration request')} className="gd-link"><Mail size={17} aria-hidden="true" />Ask for a different tool</a></p>
      </Band>
      <Questions title="Questions about connecting" items={FAQS} />
      <EndBand title="Your list is one upload away." second={{ label: 'See the roadmap', href: '/roadmap' }} />
    </Site>
  );
}
