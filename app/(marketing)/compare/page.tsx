import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Navbar, Footer } from '@/components/marketing/v2/Chrome';
import { PageHero, SectionHead } from '@/components/marketing/v2/Sections';
import { JsonLd } from '@/components/marketing/v2/JsonLd';
import { Reveal } from '@/components/ui/reveal';
import { APP_SIGNUP, MARKETING_SITE } from '@/lib/marketing/navigation';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import {
  COMPETITOR_CATEGORY_LABELS,
  PSEO_COMPETITORS,
  comparePath,
  type CompetitorCategory,
} from '@/lib/marketing/pseo-competitors';

const URL = `${MARKETING_SITE}/compare`;

export const metadata: Metadata = withShareMeta({
  title: { absolute: 'Compare GrowthDialer With Other Sales Dialers' },
  description:
    'Honest, side-by-side comparisons of GrowthDialer with Orum, Nooks, Kixie, Aircall, JustCall and other dialers: features, pricing model and who should pick which.',
  alternates: { canonical: URL },
});

/** Hub order: closest alternatives first. */
const CATEGORY_ORDER: CompetitorCategory[] = [
  'parallel-dialer',
  'power-dialer',
  'voip',
  'conversation-intelligence',
];

export default function CompareHubPage() {
  const groups = CATEGORY_ORDER.map((category) => ({
    category,
    label: COMPETITOR_CATEGORY_LABELS[category],
    items: PSEO_COMPETITORS.filter((c) => c.category === category),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="min-h-screen bg-white text-zinc-950 antialiased">
      <Navbar />
      <main>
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
        <PageHero
          eyebrow="Compare"
          title={
            <>
              GrowthDialer next to{' '}
              <br />
              the dialers you know.
            </>
          }
          lede="Each comparison is written from public product information. We say where we are unsure, and we say when the other tool is the better pick."
        />

        {groups.map((group) => (
          <section key={group.category} className="pm-section-tight">
            <div className="pm-container">
              <SectionHead eyebrow={group.label} title={`GrowthDialer vs ${group.label.toLowerCase()}.`} align="left" />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {group.items.map((c, i) => (
                  <Reveal key={c.slug} delay={Math.min(i, 5) * 60}>
                    <Link
                      href={comparePath(c.slug)}
                      className="pm-card pm-card-hover group flex h-full flex-col p-7"
                    >
                      <h2 className="pm-h-card">GrowthDialer vs {c.name}</h2>
                      <p className="pm-body mt-3 flex-1 !text-[14.5px]">{c.positioning}</p>
                      <span className="mt-5 inline-flex items-center gap-1 text-[13px] font-semibold text-violet-700">
                        Read the comparison
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </Link>
                  </Reveal>
                ))}
              </div>
            </div>
          </section>
        ))}

        <div className="pm-section-tight">
          <div className="pm-container-narrow">
            <Reveal>
              <div className="pm-card p-8 text-center sm:p-10">
                <p className="pm-eyebrow pm-eyebrow-centered">Judge it yourself</p>
                <h2 className="pm-h-section mt-3">Compare on your own calls.</h2>
                <p className="pm-body mx-auto mt-4 max-w-md">
                  Run GrowthDialer on your own list for 7 days, no credit card, and compare the
                  numbers with the tool you use today.
                </p>
                <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
                  <a href={APP_SIGNUP} className="pm-btn pm-btn-primary w-full sm:w-auto">
                    Start free trial <ArrowRight className="h-4 w-4" />
                  </a>
                  <Link href="/pricing" className="pm-btn pm-btn-secondary w-full sm:w-auto">
                    See pricing
                  </Link>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
