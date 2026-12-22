import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Navbar, Footer } from '@/components/marketing/v2/Chrome';
import { PageHero, SectionHead } from '@/components/marketing/v2/Sections';
import { JsonLd } from '@/components/marketing/v2/JsonLd';
import { Reveal } from '@/components/ui/reveal';
import { APP_SIGNUP, MARKETING_SITE } from '@/lib/marketing/navigation';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import { SOLUTION_PAGES } from '@/lib/marketing/solutions';

const URL = `${MARKETING_SITE}/solutions`;

export const metadata: Metadata = withShareMeta({
  title: { absolute: 'GrowthDialer Solutions for Sales Teams' },
  description:
    'How GrowthDialer fits SDR teams, account executives, revenue operations, agencies and larger sales floors: the problems it removes and what each team gets.',
  alternates: { canonical: URL },
});

export default function SolutionsHubPage() {
  const solutions = Object.values(SOLUTION_PAGES);

  return (
    <div className="min-h-screen bg-white text-zinc-950 antialiased">
      <Navbar />
      <main>
        <JsonLd
          data={{
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: 'GrowthDialer solutions',
            description: 'How GrowthDialer fits each kind of sales team.',
            url: URL,
            mainEntity: {
              '@type': 'ItemList',
              itemListElement: solutions.map((s, i) => ({
                '@type': 'ListItem',
                position: i + 1,
                name: s.eyebrow,
                url: `${MARKETING_SITE}/solutions/${s.slug}`,
              })),
            },
          }}
        />
        <PageHero
          eyebrow="Solutions"
          title={
            <>
              One dialer,{' '}
              <br />
              set up for your team.
            </>
          }
          lede="Pick your team to see the problems GrowthDialer removes from its day and what it gets in the product today."
        />

        <section className="pm-section-tight">
          <div className="pm-container">
            <SectionHead eyebrow="By team" title="Find your team." align="left" />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {solutions.map((s, i) => (
                <Reveal key={s.slug} delay={i * 60}>
                  <Link
                    href={`/solutions/${s.slug}`}
                    className="pm-card pm-card-hover group flex h-full flex-col p-7"
                  >
                    <p className="pm-caption !font-semibold !uppercase !tracking-[0.14em] !text-violet-700">
                      {s.eyebrow}
                    </p>
                    <h2 className="pm-h-card mt-2">
                      {s.title}
                      {s.titleAccent ? ` ${s.titleAccent}` : ''}
                    </h2>
                    <p className="pm-body mt-3 flex-1 !text-[14.5px]">{s.description}</p>
                    <span className="mt-5 inline-flex items-center gap-1 text-[13px] font-semibold text-violet-700">
                      See how it fits
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <div className="pm-section-tight">
          <div className="pm-container-narrow">
            <Reveal>
              <div className="pm-card p-8 text-center sm:p-10">
                <p className="pm-eyebrow pm-eyebrow-centered">Try it</p>
                <h2 className="pm-h-section mt-3">See it on your own list.</h2>
                <p className="pm-body mx-auto mt-4 max-w-md">
                  Start a 7-day free trial, no credit card, and make your first calls in minutes.
                </p>
                <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
                  <a href={APP_SIGNUP} className="pm-btn pm-btn-primary w-full sm:w-auto">
                    Start free trial <ArrowRight className="h-4 w-4" />
                  </a>
                  <Link href="/compare" className="pm-btn pm-btn-secondary w-full sm:w-auto">
                    Compare dialers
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
