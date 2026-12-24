import { Metadata } from "next";
import Link from "next/link";
import { STARTING_PRICE, TRIAL_DAYS } from "@/lib/marketing/plan-pricing";
import { comparePath, getCompetitorBySlug } from "@/lib/marketing/pseo-competitors";
import {
  ArticleCta,
  ArticleHeader,
  ArticleJsonLd,
  ArticleShell,
  AuthorCard,
  FaqStatic,
  Honesty,
  KeyTakeaways,
  RelatedPosts,
  Toc,
  artH2,
  artP,
} from "../article-shell";
import { withShareMeta } from "@/lib/marketing/share-metadata";

export const metadata: Metadata = withShareMeta({
  title: "7 Best AI Sales Dialers in 2026, Compared",
  description: "Seven AI sales dialers compared from their public pages and prices: features, cost, and who each one fits. Written by the team behind GrowthDialer.",
  keywords: "AI sales dialer, best sales dialer software, AI cold calling tool, sales automation platform",
  authors: [{ name: "GrowthDialer Sales Team" }],
  alternates: { canonical: "https://growthdialer.com/blog/best-ai-sales-dialer-2026" },
  openGraph: {
    url: "https://growthdialer.com/blog/best-ai-sales-dialer-2026",
    title: "7 Best AI Sales Dialers in 2026, Compared",
    description: "Seven AI sales dialers compared from their public pages and prices.",
    type: "article",
    publishedTime: "2026-04-09T00:00:00Z",
    modifiedTime: "2026-12-24T00:00:00Z",
    authors: ["GrowthDialer Sales Team"],
  },
  twitter: {
    card: "summary_large_image",
    title: "7 Best AI Sales Dialers in 2026, Compared",
    description: "Seven AI sales dialers compared from their public pages and prices.",
  },
});

/** Facts come from lib/marketing/pseo-competitors.ts, read on each tool's own pricing page. */
const TOOLS = ['orum', 'nooks', 'phoneburner', 'kixie', 'aircall', 'apollo'].flatMap((slug) => getCompetitorBySlug(slug) ?? []);

const TOC = [
  { id: 'key-takeaways', title: 'The short version' },
  { id: 'what-is-it', title: 'What “AI sales dialer” means' },
  { id: 'methodology', title: 'How we compared them' },
  { id: 'comparison', title: 'All seven in one table' },
  { id: 'growthdialer', title: '1. GrowthDialer, our own' },
  ...TOOLS.map((t, i) => ({ id: t.slug, title: `${i + 2}. ${t.name}` })),
  { id: 'choose', title: 'How to choose' },
  { id: 'faq', title: 'Questions people ask' },
];

const NOT_LISTED = 'Not on their pricing page';

export default function BestAISalesDialers2026() {
  return (
    <ArticleShell>
      <ArticleJsonLd
        title="7 Best AI Sales Dialers in 2026, Compared"
        description="Seven AI sales dialers compared from their public pages and prices: features, cost, and who each one fits. Written by the team behind GrowthDialer."
        slug="best-ai-sales-dialer-2026"
        datePublished="2026-04-09T00:00:00Z"
        dateModified="2026-12-24T00:00:00Z"
      />
      <ArticleHeader
        category="Reviews"
        title="7 AI sales dialers in 2026, compared"
        lede="What each one costs, what it does and who it suits, from its own pricing page. One of the seven is ours, so we also say where the others are the better choice."
        date="Updated December 24, 2026"
        readTime="6 min read"
        wordCount={1300}
        crumb="7 AI sales dialers in 2026"
      />

      <div className="pm-container-narrow max-w-3xl pb-24">
        <Honesty />

        <div id="key-takeaways" className="scroll-mt-28">
          <KeyTakeaways
            items={[
              '<strong>Calling from a list, small team:</strong> GrowthDialer, PhoneBurner and Kixie can each be tried without talking to a salesperson first.',
              '<strong>Nine reps or more, with live coaching:</strong> look at Orum and Nooks. Neither shows a price on its site.',
              '<strong>One phone system for sales and support:</strong> Aircall.',
              '<strong>You have no list yet:</strong> Apollo.io, because the contact data comes with it.',
            ]}
          />
        </div>

        <Toc items={TOC} />

        <section id="what-is-it" className="scroll-mt-28">
          <h2 className={artH2}>What “AI sales dialer” means</h2>
          <p className={artP}>
            The name covers different things. In most tools the AI works around the call: it writes the
            transcript, sums up what was said and fills in notes. In some it also listens while you talk
            and helps you or your manager. A few companies sell software that holds the conversation
            itself. That is another kind of product, and this page is not about it.
          </p>
          <p className={artP}>
            Dialing is the other half. A <strong>power dialer</strong> calls one person after another.
            A <strong>parallel dialer</strong> calls several at once and gives you the first one who
            picks up. <Link href="/blog/parallel-dialer-vs-power-dialer">We explain here which one fits your list.</Link>
          </p>
        </section>

        <section id="methodology" className="scroll-mt-28">
          <h2 className={artH2}>How we compared them</h2>
          <p className={artP}>
            We read the pricing page of each tool on December 24, 2026. If a page did not say
            something, we write that instead of guessing. We did not test the other products side by
            side, so there are no scores or stars here. The order after our own is not a ranking.
          </p>
        </section>

        <section id="comparison" className="scroll-mt-28">
          <h2 className={artH2}>All seven in one table</h2>
          <div className="mt-8 overflow-x-auto rounded-2xl border border-zinc-950/[0.08]" tabIndex={0} role="region" aria-label="Comparison table">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-950/[0.08] bg-zinc-50/80">
                  {['Tool', 'Price for one seat', 'Several calls at once', 'Free trial'].map((h) => <th key={h} scope="col" className="p-4 font-semibold">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                <tr className="bg-violet-50">
                  <th scope="row" className="p-4 font-semibold">GrowthDialer</th>
                  <td className="p-4">From {STARTING_PRICE.monthly} a month, or {STARTING_PRICE.annual} billed yearly</td>
                  <td className="p-4">Up to 5, on Pro</td>
                  <td className="p-4">{TRIAL_DAYS} days, no credit card</td>
                </tr>
                {TOOLS.map((t) => (
                  <tr key={t.slug} className="border-t border-zinc-950/[0.08] text-zinc-600">
                    <th scope="row" className="p-4 font-semibold text-zinc-950">{t.name}</th>
                    <td className="p-4">{t.facts.price ?? NOT_LISTED}</td>
                    <td className="p-4">{t.facts.lines ?? NOT_LISTED}</td>
                    <td className="p-4">{t.facts.trial ?? NOT_LISTED}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="growthdialer" className="scroll-mt-28">
          <h2 className={artH2}>1. GrowthDialer, our own</h2>
          <p className={artP}>
            A sales dialer in the browser for people who call from a list every day. It dials one by one
            or up to five at once, writes up recorded calls, and takes a message when someone calls back
            and you cannot answer. Prices are <Link href="/pricing">on the site</Link> and you can start alone.
          </p>
          <p className={artP}>
            <strong>Choose something else if</strong> you need your CRM connected today, live coaching
            for managers, or a contact database. We have none of these yet.
          </p>
        </section>

        {TOOLS.map((t, i) => (
          <section key={t.slug} id={t.slug} className="scroll-mt-28">
            <h2 className={artH2}>{i + 2}. {t.name}</h2>
            <p className={artP}>{t.about}</p>
            <p className={artP}><strong>Choose {t.name} if</strong> {t.better}</p>
            <p className={artP}><strong>Choose GrowthDialer if</strong> {t.ours}</p>
            <p className={artP}>
              <Link href={comparePath(t.slug)}>GrowthDialer and {t.name} side by side</Link>, or{' '}
              <a href={t.source} rel="nofollow noopener" target="_blank">see their pricing page</a>.
            </p>
          </section>
        ))}

        <section id="choose" className="scroll-mt-28">
          <h2 className={artH2}>How to choose</h2>
          <p className={artP}>Three questions settle most of it.</p>
          <ol className="mt-5 list-decimal space-y-3 pl-5">
            <li className="pm-body pl-1"><strong>How many people will call?</strong> Some tools have a smallest team size. Orum’s page says nine seats, Aircall’s says three.</li>
            <li className="pm-body pl-1"><strong>What must it connect to on day one?</strong> If the answer is Salesforce or HubSpot, check that first and drop every tool that cannot do it, ours included.</li>
            <li className="pm-body pl-1"><strong>Can you try it on your own list?</strong> A demo with someone else’s data tells you little. An hour of your own calls tells you a lot.</li>
          </ol>
        </section>

        <section id="faq" className="scroll-mt-28">
          <h2 className={artH2}>Questions people ask</h2>
          <FaqStatic
            items={[
              {
                q: 'Does an AI sales dialer talk to people for me?',
                a: 'Most do not. They dial, and write things down after the call. GrowthDialer does not place calls on its own. Its AI Receptionist only answers calls you miss.',
              },
              {
                q: 'Does a dialer make my calls legal?',
                a: 'No. Software can check calling hours, keep your own do-not-call list and play a recording notice. GrowthDialer does those three. It does not check the national do-not-call registry for you, so ask a lawyer about your own calling.',
              },
              {
                q: 'Can I keep my CRM?',
                a: 'Usually, but check how. GrowthDialer moves leads and calls as CSV files today, and its HubSpot connection is still being built.',
              },
              {
                q: 'What does it cost to try?',
                a: `GrowthDialer is free for ${TRIAL_DAYS} days without a credit card. For the others, the table above shows what their pages say.`,
              },
            ]}
          />
        </section>

        <AuthorCard />

        <RelatedPosts
          posts={[
            {
              slug: 'how-parallel-dialing-works',
              title: 'How parallel dialing works',
              excerpt: 'What happens on each line, and when it beats calling one by one.',
            },
            {
              slug: 'replace-sdr-team-with-ai',
              title: 'Can AI replace an SDR team?',
              excerpt: 'What software can take over today, and what it cannot.',
            },
          ]}
        />

        <ArticleCta />
      </div>
    </ArticleShell>
  );
}
