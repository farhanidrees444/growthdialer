import type { Metadata } from 'next';
import Link from 'next/link';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import { PLAN_PRICES, usd } from '@/lib/marketing/plan-pricing';
import {
  ArticleCta,
  ArticleHeader,
  ArticleJsonLd,
  ArticleShell,
  AuthorCard,
  FaqStatic,
  KeyTakeaways,
  RelatedPosts,
  Toc,
  artH2,
  artP,
} from '../article-shell';

const SLUG = 'replace-sdr-team-with-ai';
const TITLE = 'Can AI replace an SDR team?';
const DESCRIPTION = 'What software can take over from a sales rep today, what it cannot, and how to work out if it saves you money.';
const PUBLISHED = '2026-04-09T00:00:00Z';
const MODIFIED = '2026-12-24T00:00:00Z';

export const metadata: Metadata = withShareMeta({
  title: TITLE,
  description: DESCRIPTION,
  authors: [{ name: 'GrowthDialer team' }],
  alternates: { canonical: `https://growthdialer.com/blog/${SLUG}` },
  openGraph: {
    url: `https://growthdialer.com/blog/${SLUG}`,
    title: TITLE,
    description: DESCRIPTION,
    type: 'article',
    publishedTime: PUBLISHED,
    modifiedTime: MODIFIED,
    authors: ['GrowthDialer team'],
  },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
});

const TOC = [
  { id: 'day', title: 'Where a rep’s day goes' },
  { id: 'table', title: 'What to hand over and what to keep' },
  { id: 'voice-agents', title: 'What about AI that makes the calls?' },
  { id: 'money', title: 'Work out what it is worth' },
  { id: 'steps', title: 'A careful way to start' },
  { id: 'faq', title: 'Questions people ask' },
];

const PRO = PLAN_PRICES.find((p) => p.id === 'pro')!;

export default function Page() {
  return (
    <ArticleShell>
      <ArticleJsonLd title={TITLE} description={DESCRIPTION} slug={SLUG} datePublished={PUBLISHED} dateModified={MODIFIED} />
      <ArticleHeader
        category="Guide"
        title={TITLE}
        lede="Short answer: not the talking. It can take most of the typing. Here is how to tell the two apart before you change your team."
        date="Updated December 24, 2026"
        readTime="4 min read"
        wordCount={800}
        crumb="Can AI replace an SDR team?"
      />

      <div className="pm-container-narrow max-w-3xl pb-24">
        <KeyTakeaways
          items={[
            'Software already does much of the work <strong>around</strong> the call: dialing, notes, summaries, reminders.',
            'The conversation still needs a person when the answer is not in a script.',
            'Do not start with “how many people can we remove”. Start with <strong>how much of the day is spent talking</strong>.',
            'GrowthDialer has no AI that calls people for you.',
          ]}
        />
        <Toc items={TOC} />

        <section id="day" className="scroll-mt-28">
          <h2 className={artH2}>Where a rep’s day goes</h2>
          <p className={artP}>Follow a rep for one day and write down what fills it: finding the next person, dialing, listening to rings, leaving voicemails, typing notes, updating the CRM and, between all that, talking to people.</p>
          <p className={artP}>Only the last one books meetings. The rest is work a computer is good at.</p>
        </section>

        <section id="table" className="scroll-mt-28">
          <h2 className={artH2}>What to hand over and what to keep</h2>
          <div className="mt-8 overflow-x-auto rounded-2xl border border-zinc-950/[0.08]" tabIndex={0} role="region" aria-label="Table">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead><tr className="bg-zinc-50/80"><th scope="col" className="p-4 font-semibold">Work</th><th scope="col" className="p-4 font-semibold">Software today</th><th scope="col" className="p-4 font-semibold">Still needs a person</th></tr></thead>
              <tbody>
                <tr className="border-t border-zinc-950/[0.08]"><th scope="row" className="p-4 font-semibold">Dialing and skipping voicemails</th><td className="p-4 text-zinc-600">Yes</td><td className="p-4 text-zinc-600">No</td></tr>
                <tr className="border-t border-zinc-950/[0.08]"><th scope="row" className="p-4 font-semibold">Writing down what was said</th><td className="p-4 text-zinc-600">Yes</td><td className="p-4 text-zinc-600">To check it</td></tr>
                <tr className="border-t border-zinc-950/[0.08]"><th scope="row" className="p-4 font-semibold">Answering a missed call and taking a message</th><td className="p-4 text-zinc-600">Yes</td><td className="p-4 text-zinc-600">To call back</td></tr>
                <tr className="border-t border-zinc-950/[0.08]"><th scope="row" className="p-4 font-semibold">Listing who to call again</th><td className="p-4 text-zinc-600">Yes</td><td className="p-4 text-zinc-600">No</td></tr>
                <tr className="border-t border-zinc-950/[0.08]"><th scope="row" className="p-4 font-semibold">Finding out what the buyer really needs</th><td className="p-4 text-zinc-600">No</td><td className="p-4 text-zinc-600">Yes</td></tr>
                <tr className="border-t border-zinc-950/[0.08]"><th scope="row" className="p-4 font-semibold">Handling “we tried this and it failed”</th><td className="p-4 text-zinc-600">No</td><td className="p-4 text-zinc-600">Yes</td></tr>
                <tr className="border-t border-zinc-950/[0.08]"><th scope="row" className="p-4 font-semibold">Agreeing on a price</th><td className="p-4 text-zinc-600">No</td><td className="p-4 text-zinc-600">Yes</td></tr>
              </tbody>
            </table>
          </div>
          <p className={artP}>This is our own view from building and using a dialer, not a study.</p>
        </section>

        <section id="voice-agents" className="scroll-mt-28">
          <h2 className={artH2}>What about AI that makes the calls?</h2>
          <p className={artP}>It exists, and it is getting better. Before you use it on people who have never heard of you, ask three things. Is it legal? In the United States the FCC treats AI-generated voices as artificial voices, <a href="https://www.fcc.gov/document/fcc-confirms-tcpa-applies-ai-technologies-generate-human-voices" target="_blank" rel="noopener">so its rules on robocalls and consent apply</a>. Will people stay on the line when they notice? And who answers for it when it says something untrue?</p>
          <p className={artP}>GrowthDialer does not offer this. Our AI Receptionist answers calls you miss and takes a message, which is a different job: the other person called you.</p>
        </section>

        <section id="money" className="scroll-mt-28">
          <h2 className={artH2}>Work out what it is worth</h2>
          <p className={artP}>You need four numbers of your own.</p>
          <ul className="mt-5 list-disc space-y-3 pl-5 marker:text-violet-600">
            <li className="pm-body pl-1">How many hours a day one rep spends on notes, dialing and logging</li>
            <li className="pm-body pl-1">What an hour of that rep costs you, everything included</li>
            <li className="pm-body pl-1">How many of those hours the tool gave back in a one-week trial</li>
            <li className="pm-body pl-1">What the tool costs for each person</li>
          </ul>
          <p className={artP}>For example, with invented numbers: a rep who costs $30 an hour and gets back one hour a day saves you $600 of time over 20 working days. {PRO.name} costs {usd(PRO.monthly)} a month for one seat. If the trial shows ten minutes instead of an hour, the time is worth $100 and it does not pay for itself. So measure it.</p>
        </section>

        <section id="steps" className="scroll-mt-28">
          <h2 className={artH2}>A careful way to start</h2>
          <ul className="mt-5 list-disc space-y-3 pl-5 marker:text-violet-600">
            <li className="pm-body pl-1"><strong>Week 1:</strong> count calls, conversations and meetings as they are now.</li>
            <li className="pm-body pl-1"><strong>Week 2:</strong> give one or two reps the tool, on the same kind of list.</li>
            <li className="pm-body pl-1"><strong>Week 3:</strong> compare conversations and meetings. Ask the reps what annoyed them.</li>
            <li className="pm-body pl-1"><strong>Then decide</strong> whether to add people to the tool, or change nothing.</li>
          </ul>
          <p className={artP}>If it works, you have the same team with more time on the phone.</p>
        </section>

        <section id="faq" className="scroll-mt-28">
          <h2 className={artH2}>Questions people ask</h2>
          <FaqStatic
            items={[
              { q: 'Will AI take SDR jobs?', a: 'Nobody knows, and we will not pretend to. Today it does the typing and the waiting well. People who are good in a conversation are still hard to replace.' },
              { q: 'Are AI call summaries accurate?', a: 'Not always. Names and numbers are where to look first. The transcript is there so you can check before you send anything to a customer.' },
              { q: 'Which plan has summaries?', a: 'Growth and Pro, for recorded calls. Recording itself is on every paid plan.' },
            ]}
          />
        </section>

        <AuthorCard />
        <RelatedPosts
          posts={[
            { slug: 'how-parallel-dialing-works', title: 'How parallel dialing works', excerpt: 'What happens on each line, from ring to hello.' },
            { slug: 'best-ai-sales-dialer-2026', title: '7 AI sales dialers in 2026, compared', excerpt: 'Prices and features from their own pages.' },
          ]}
        />
        <ArticleCta />
      </div>
    </ArticleShell>
  );
}
