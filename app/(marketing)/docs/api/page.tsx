import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Timer, TerminalSquare } from 'lucide-react';
import { Navbar, Footer } from '@/components/marketing/v2/Chrome';
import { PageHero } from '@/components/marketing/v2/Sections';
import { Reveal } from '@/components/ui/reveal';
import { MARKETING_SITE } from '@/lib/marketing/navigation';
import { BreadcrumbJsonLd } from '@/components/marketing/v2/BreadcrumbJsonLd';
import { FEATURES, STATUS_LABEL } from '@/lib/marketing/feature-status';
import { withShareMeta } from "@/lib/marketing/share-metadata";

export const metadata: Metadata = withShareMeta({
  title: 'Public API — Roadmap',
  description:
    'A public GrowthDialer REST API and webhooks are on the roadmap and not available yet. Today, CSV import and export move your data in and out.',
  alternates: { canonical: `${MARKETING_SITE}/docs/api` },
});

const PLANNED = [
  { title: 'Leads', desc: 'Create, update, and list leads in a workspace.' },
  { title: 'Calls', desc: 'Call history with disposition, duration, and recording link.' },
  { title: 'Webhooks', desc: 'Events when a call ends, a disposition is set, or a meeting is booked.' },
];

const TODAY = [
  { title: 'CSV import', desc: 'Upload leads with column mapping from the Leads page.' },
  { title: 'CSV export', desc: 'Export leads and call history whenever you need them elsewhere.' },
];

export default function ApiReferencePage() {
  return (
    <div className="min-h-screen bg-white text-zinc-950 antialiased">
      <Navbar />
      <BreadcrumbJsonLd
        crumbs={[
          { name: 'Docs', path: '/docs' },
          { name: 'API', path: '/docs/api' },
        ]}
      />
      <main>
        <PageHero
          eyebrow={`Public API · ${STATUS_LABEL[FEATURES.publicApi.status]}`}
          title={
            <>
              A public API is{' '}
              <br />
              on the roadmap.
            </>
          }
          lede="There is no public REST API or webhook delivery yet, so there are no endpoints or tokens to document. Here’s what’s planned, and how teams move data in and out today."
        />

        <div className="pm-section-tight">
          <div className="pm-container-narrow">
            <Reveal>
              <article className="pm-card p-7">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-600/10 text-violet-700">
                    <Timer className="h-5 w-5" />
                  </span>
                  <h2 className="pm-h-card">What’s planned</h2>
                </div>
                <ul className="mt-4 divide-y divide-zinc-950/[0.06]">
                  {PLANNED.map((item) => (
                    <li key={item.title} className="py-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <code className="rounded-md bg-zinc-950/[0.04] px-2.5 py-1 font-mono text-[13px] text-zinc-800">
                          {item.title}
                        </code>
                        <span className="rounded-md bg-zinc-950/[0.06] px-2.5 py-1 font-mono text-[11px] font-bold tracking-wide text-zinc-500">
                          {STATUS_LABEL.roadmap}
                        </span>
                      </div>
                      <p className="pm-body mt-2.5 !text-[14px]">{item.desc}</p>
                    </li>
                  ))}
                </ul>
              </article>
            </Reveal>

            <Reveal delay={80}>
              <div className="pm-card mt-6 overflow-hidden !p-0">
                <h2 className="flex items-center gap-3 border-b border-zinc-950/[0.06] px-7 py-5">
                  <TerminalSquare className="h-5 w-5 text-violet-700" />
                  <span className="pm-h-card !text-[1.15rem]">Available today</span>
                </h2>
                <ul className="divide-y divide-zinc-950/[0.06]">
                  {TODAY.map((item) => (
                    <li key={item.title} className="px-7 py-5">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="rounded-md bg-emerald-500/12 px-2.5 py-1 font-mono text-[11px] font-bold tracking-wide text-emerald-700">
                          {STATUS_LABEL.live}
                        </span>
                        <span className="font-semibold text-zinc-900">{item.title}</span>
                      </div>
                      <p className="pm-body mt-2.5 !text-[14px]">{item.desc}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          </div>
        </div>

        {/* Page-specific closing CTA */}
        <div className="pm-section-tight">
          <div className="pm-container-narrow">
            <Reveal>
              <div className="pm-card p-8 text-center sm:p-10">
                <p className="pm-eyebrow pm-eyebrow-centered">Tell us what you need</p>
                <h2 className="pm-h-section mt-3">Waiting on the API?</h2>
                <p className="pm-body mx-auto mt-4 max-w-md">
                  The API and webhooks are on the roadmap. Tell us what you want to build — the most
                  requested use cases shape what ships first.
                </p>
                <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
                  <Link href="/contact-sales" className="pm-btn pm-btn-primary w-full sm:w-auto">
                    Contact sales <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link href="/docs" className="pm-btn pm-btn-secondary w-full sm:w-auto">
                    Back to docs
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
