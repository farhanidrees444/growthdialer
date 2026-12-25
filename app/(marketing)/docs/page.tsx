import type { Metadata } from 'next';
import { JsonLd } from '@/components/marketing/v2/JsonLd';
import Link from 'next/link';
import { Band, EndBand, Site, Top } from '@/components/marketing/site/Site';
import { DOC_SECTIONS } from '@/lib/marketing/docs-data';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import { MARKETING_SITE } from '@/lib/marketing/navigation';

export const metadata: Metadata = withShareMeta({
  title: 'Help: set up and start calling',
  description:
    'GrowthDialer docs: setup, power and parallel dialing, lead import, recordings, AI Receptionist, and team roles.',
  alternates: { canonical: `${MARKETING_SITE}/docs` },
});

export default function DocsPage() {
  return (
    <Site>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'TechArticle', name: 'GrowthDialer help', description: 'How to set up and use the GrowthDialer sales dialer.', url: `${MARKETING_SITE}/docs` }} />
      <Top cta={false} title="From sign-up to your first good call" lede="Short answers for each part of the app. Read it once, then keep it open while you try." second={{ label: 'Ask a person', href: '/contact-sales' }} />
      <Band>
        <div className="gd-two gd-docs">
          <nav aria-label="On this page"><ul>{DOC_SECTIONS.map((s) => <li key={s.id}><a href={`#${s.id}`}>{s.title}</a></li>)}</ul></nav>
          <div>
            {DOC_SECTIONS.map((s) => (
              <section key={s.id} id={s.id} className="scroll-mt-28">
                <h2>{s.title}</h2>
                <dl>{s.answers.map((a) => <div key={a.q}><dt>{a.q}</dt><dd>{a.a}</dd></div>)}</dl>
                {s.more && <p className="flex flex-wrap gap-x-8 gap-y-3">{s.more.map((m) => <Link key={m.href} href={m.href} className="gd-link">{m.label}</Link>)}</p>}
              </section>
            ))}
          </div>
        </div>
      </Band>
      <EndBand title="Open it and try along." second={{ label: 'Ask a person', href: '/contact-sales' }} />
    </Site>
  );
}
