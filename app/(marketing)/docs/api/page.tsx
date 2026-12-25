import type { Metadata } from 'next';
import { BreadcrumbJsonLd } from '@/components/marketing/v2/BreadcrumbJsonLd';
import { Band, LinkList, Points, Site, Top } from '@/components/marketing/site/Site';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import { MARKETING_SITE } from '@/lib/marketing/navigation';

export const metadata: Metadata = withShareMeta({
  title: 'Public API: planned',
  description:
    'A public GrowthDialer REST API and webhooks are on the roadmap and not available yet. Today, CSV import and export move your data in and out.',
  alternates: { canonical: `${MARKETING_SITE}/docs/api` },
});

export default function ApiReferencePage() {
  return (
    <Site>
      <BreadcrumbJsonLd crumbs={[{ name: 'Docs', path: '/docs' }, { name: 'API', path: '/docs/api' }]} />
      <Top cta={false} title="There is no public API yet" lede="It is planned. Until it exists there are no endpoints or tokens to document, so here is what we have in mind and what works today." second={{ label: 'Tell us what you would build', href: '/contact-sales' }} />
      <Band title="Planned">
        <Points items={[
          { title: 'Leads', body: 'Create, change and list the leads in your account.' },
          { title: 'Calls', body: 'Read the call history with results, length and recordings.' },
          { title: 'Webhooks', body: 'Hear about it when a call ends or a meeting is booked.' },
        ]} />
      </Band>
      <Band tone="soft" title="Works today">
        <LinkList items={[
          { title: 'CSV in', body: 'Upload leads from any tool and match the columns.', href: '/docs#leads' },
          { title: 'CSV out', body: 'Export leads and calls whenever you need them somewhere else.', href: '/integrations' },
        ]} />
      </Band>
    </Site>
  );
}
