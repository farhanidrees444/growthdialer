import type { Metadata } from 'next';
import Link from 'next/link';
import { withShareMeta } from '@/lib/marketing/share-metadata';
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

const SLUG = 'how-parallel-dialing-works';
const TITLE = 'How parallel dialing works, line by line';
const DESCRIPTION = 'What happens when a dialer calls several people at once: who gets connected, what a voicemail gets, what the rules say, and how many lines to use.';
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
  { id: 'one-round', title: 'One round, step by step' },
  { id: 'math', title: 'Does it really give you more conversations?' },
  { id: 'second-pickup', title: 'What if two people pick up?' },
  { id: 'delay', title: 'The short silence after hello' },
  { id: 'lines', title: 'How many lines should you use?' },
  { id: 'rules', title: 'Is it legal?' },
  { id: 'start', title: 'Your first day with it' },
  { id: 'faq', title: 'Questions people ask' },
];

export default function Page() {
  return (
    <ArticleShell>
      <ArticleJsonLd title={TITLE} description={DESCRIPTION} slug={SLUG} datePublished={PUBLISHED} dateModified={MODIFIED} />
      <ArticleHeader
        category="Dialer mechanics"
        title={TITLE}
        lede="You press start and three phones ring in three places. Here is what happens next, what can go wrong, and how to use it without annoying anyone."
        date="Updated December 24, 2026"
        readTime="4 min read"
      />

      <div className="pm-container-narrow max-w-3xl pb-24">
        <KeyTakeaways
          items={[
            'A parallel dialer calls <strong>several people at once</strong> and gives you the first one who picks up.',
            'It helps most when your list is large and <strong>few people answer</strong>.',
            'It uses up a list faster, and a second person can pick up at the same moment. <strong>Start with two or three lines.</strong>',
            'The rules on calling, consent and recording stay with you however you dial.',
          ]}
        />
        <Toc items={TOC} />

        <section id="one-round" className="scroll-mt-28">
          <h2 className={artH2}>One round, step by step</h2>
          <p className={artP}>Say you call with three lines. This is what happens in the next half minute.</p>
          <ul className="mt-5 list-disc space-y-3 pl-5 marker:text-violet-600">
            <li className="pm-body pl-1"><strong>Three phones ring.</strong> The dialer takes the next three people from your list. Anyone on your do-not-call list, or outside calling hours, is left out.</li>
            <li className="pm-body pl-1"><strong>One goes to voicemail.</strong> The dialer notices the recorded greeting. It ends that call, or leaves the message you recorded earlier.</li>
            <li className="pm-body pl-1"><strong>One picks up.</strong> You are connected, and their name is on your screen.</li>
            <li className="pm-body pl-1"><strong>The third is still ringing.</strong> That call is ended.</li>
            <li className="pm-body pl-1"><strong>You talk, then say how it went.</strong> The next three phones ring.</li>
          </ul>
          <p className={artP}>With a power dialer the same three people would ring one after another, and you would listen to every ring and every greeting.</p>
        </section>

        <section id="math" className="scroll-mt-28">
          <h2 className={artH2}>Does it really give you more conversations?</h2>
          <p className={artP}>Often, yes. Work it out with your own numbers. Here is an example with invented ones.</p>
          <div className="mt-8 overflow-x-auto rounded-2xl border border-zinc-950/[0.08]" tabIndex={0} role="region" aria-label="Table">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead><tr className="bg-zinc-50/80"><th scope="col" className="p-4 font-semibold">Example only</th><th scope="col" className="p-4 font-semibold">One line</th><th scope="col" className="p-4 font-semibold">Three lines</th></tr></thead>
              <tbody>
                <tr className="border-t border-zinc-950/[0.08]"><th scope="row" className="p-4 font-semibold">Calls in an hour</th><td className="p-4 text-zinc-600">40</td><td className="p-4 text-zinc-600">100</td></tr>
                <tr className="border-t border-zinc-950/[0.08]"><th scope="row" className="p-4 font-semibold">People who pick up</th><td className="p-4 text-zinc-600">5 in 100</td><td className="p-4 text-zinc-600">5 in 100</td></tr>
                <tr className="border-t border-zinc-950/[0.08]"><th scope="row" className="p-4 font-semibold">Conversations in an hour</th><td className="p-4 text-zinc-600">2</td><td className="p-4 text-zinc-600">5</td></tr>
              </tbody>
            </table>
          </div>
          <p className={artP}>The calls do not triple, because dialing stops while you talk. If many people on your list pick up, you spend the hour talking either way, and extra lines add little.</p>
        </section>

        <section id="second-pickup" className="scroll-mt-28">
          <h2 className={artH2}>What if two people pick up?</h2>
          <p className={artP}>This is the weak point of every parallel dialer. You can talk to one person. The other says hello and hears nothing, or a short message. That is called an abandoned call.</p>
          <p className={artP}>More lines make it more likely. The United States and the United Kingdom also limit how often it may happen in the calls their rules cover. <Link href="/blog/parallel-dialer-vs-power-dialer#compliance">We explain those limits here.</Link></p>
        </section>

        <section id="delay" className="scroll-mt-28">
          <h2 className={artH2}>The short silence after hello</h2>
          <p className={artP}>The dialer needs a moment to tell a person from a machine, and another to connect you. If that takes too long, the person hangs up. When you try any parallel dialer, ours included, call your own phone with it and listen to that gap.</p>
          <p className={artP}>It will also be wrong sometimes, and take a person for a voicemail or the other way round. Listen to a few recordings each week to see how often.</p>
        </section>

        <section id="lines" className="scroll-mt-28">
          <h2 className={artH2}>How many lines should you use?</h2>
          <ul className="mt-5 list-disc space-y-3 pl-5 marker:text-violet-600">
            <li className="pm-body pl-1"><strong>One line</strong> for people who asked you to call, for callbacks, and for accounts where you want to read the notes first.</li>
            <li className="pm-body pl-1"><strong>Two or three lines</strong> to begin with on a cold list.</li>
            <li className="pm-body pl-1"><strong>Four or five lines</strong> only when very few people pick up and one opening works for everyone on the list.</li>
          </ul>
          <p className={artP}>GrowthDialer calls up to five people at once on Pro. Power dialing, one after another, is in every plan. <Link href="/blog/parallel-dialer-cost">Here is what this costs with us and with nine other tools.</Link></p>
        </section>

        <section id="rules" className="scroll-mt-28">
          <h2 className={artH2}>Is it legal?</h2>
          <p className={artP}>That depends on where you and the other person are, whether the number is a mobile, and what you sell. A dialer does not decide it for you. Check do-not-call lists, calling hours, consent and recording notices before you start. <Link href="/blog/cold-call-compliance-check">This checklist goes through them</Link>, and a lawyer should look at your own case.</p>
        </section>

        <section id="start" className="scroll-mt-28">
          <h2 className={artH2}>Your first day with it</h2>
          <ul className="mt-5 list-disc space-y-3 pl-5 marker:text-violet-600">
            <li className="pm-body pl-1">Pick one list where the same opening fits everybody.</li>
            <li className="pm-body pl-1">Clean it: remove wrong numbers and people who asked not to be called.</li>
            <li className="pm-body pl-1">Record a short voicemail with your name, your company and your number.</li>
            <li className="pm-body pl-1">Begin with two lines for an hour. Then count conversations, not calls.</li>
            <li className="pm-body pl-1">Listen to three recordings before you add a line.</li>
          </ul>
        </section>

        <section id="faq" className="scroll-mt-28">
          <h2 className={artH2}>Questions people ask</h2>
          <FaqStatic
            items={[
              { q: 'Is a parallel dialer the same as a robocall?', a: 'No. A robocall plays a recording to whoever answers. A parallel dialer connects a real person. Some of the same rules can still apply, so check the ones for your list.' },
              { q: 'Will my number be marked as spam?', a: 'It can happen with any dialer when one number makes many short calls. Spread the calls over several numbers and keep a daily limit. GrowthDialer stops at 100 calls a day for each number.' },
              { q: 'Do I need it if I call 30 people a day?', a: 'Probably not. A power dialer will get you through 30 calls, and you can read each lead before it rings.' },
            ]}
          />
        </section>

        <AuthorCard />
        <RelatedPosts
          posts={[
            { slug: 'parallel-dialer-vs-power-dialer', title: 'Parallel dialer or power dialer?', excerpt: 'How to choose for your list, with a cost example.' },
            { slug: 'cold-calling-connect-rates-2027', title: 'What moves pick-up rates', excerpt: 'Number reputation, timing, local numbers and list quality.' },
          ]}
        />
        <ArticleCta />
      </div>
    </ArticleShell>
  );
}
