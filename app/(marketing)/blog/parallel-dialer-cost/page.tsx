import type { Metadata } from 'next';
import Link from 'next/link';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import { PLAN_PRICES, TRIAL_DAYS, usd } from '@/lib/marketing/plan-pricing';
import { LIMITS } from '@/lib/v2/plan';
import {
  ArticleCta,
  ArticleHeader,
  ArticleJsonLd,
  ArticleShell,
  ArticleTable,
  AuthorCard,
  FaqStatic,
  Honesty,
  KeyTakeaways,
  RelatedPosts,
  Toc,
  artBullets,
  artH2,
  artP,
} from '../article-shell';

const SLUG = 'parallel-dialer-cost';
const TITLE = 'How much does a parallel dialer cost?';
const DESCRIPTION = 'What ten parallel dialers charge for 1, 3 and 10 people, read from their own pricing pages, and the extra costs to ask about before you sign.';
const PUBLISHED = '2026-12-25T00:00:00Z';

export const metadata: Metadata = withShareMeta({
  title: 'Parallel Dialer Cost for 1, 3 and 10 People',
  description: DESCRIPTION,
  authors: [{ name: 'GrowthDialer team' }],
  alternates: { canonical: `https://growthdialer.com/blog/${SLUG}` },
  openGraph: {
    url: `https://growthdialer.com/blog/${SLUG}`,
    title: TITLE,
    description: DESCRIPTION,
    type: 'article',
    publishedTime: PUBLISHED,
    modifiedTime: PUBLISHED,
    authors: ['GrowthDialer team'],
  },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
});

const price = (id: 'starter' | 'growth' | 'pro') => PLAN_PRICES.find((p) => p.id === id)!;
const STARTER = price('starter');
const GROWTH = price('growth');
const PRO = price('pro');

const TEAMS = [1, 3, 10];
const forTeams = (perPerson: number) => TEAMS.map((n) => usd(Math.round(perPerson * n)));
/** Autotouch: $299 for one person; $599 covers two, and each person after that is $100. */
const AUTOTOUCH = [299, 699, 1399].map(usd);

/** Prices read on each tool's own page on 25 December 2026. Read them again before changing the date. */
const SOURCES = [
  { name: 'Autotouch', url: 'https://www.autotouch.ai/pricing' },
  { name: 'CallCloud', url: 'https://www.callcloud.app/pricing' },
  { name: 'JustCall', url: 'https://justcall.io/pricing/' },
  { name: 'Kixie', url: 'https://www.kixie.com/pricing' },
  { name: 'Nooks', url: 'https://www.nooks.ai/pricing' },
  { name: 'Orum', url: 'https://www.orum.com/pricing' },
  { name: 'PowerDialer.ai', url: 'https://powerdialer.ai/pricing' },
  { name: 'Salesfinity', url: 'https://salesfinity.ai/pricing' },
  { name: 'Trellus', url: 'https://www.trellus.ai/pricing' },
];

const TOC = [
  { id: 'prices', title: 'Prices for 1, 3 and 10 people' },
  { id: 'hidden', title: 'The ones that do not show a price' },
  { id: 'minutes', title: 'Minutes can change the order' },
  { id: 'step', title: 'What the extra lines cost you' },
  { id: 'ask', title: 'Six questions before you pay' },
  { id: 'which', title: 'Which one for which team' },
  { id: 'faq', title: 'Questions people ask' },
];

export default function Page() {
  return (
    <ArticleShell>
      <ArticleJsonLd title={TITLE} description={DESCRIPTION} slug={SLUG} datePublished={PUBLISHED} />
      <ArticleHeader
        category="Buying guides"
        title={TITLE}
        lede={`Where a price is published, one person pays between ${usd(PRO.monthly)} and $299 a month. What a team pays depends on three things the big number on the page leaves out.`}
        date="December 25, 2026"
        readTime="6 min read"
      />

      <div className="pm-container-narrow max-w-3xl pb-24">
        <Honesty />
        <KeyTakeaways
          items={[
            `Six of the ten dialers here publish a price for several lines. <strong>One person pays ${usd(PRO.monthly)} to $299 a month</strong>.`,
            'The other four ask you to talk to sales. One of them, Orum, also starts at <strong>nine seats</strong>.',
            'Check the <strong>minutes</strong> before the price. A cheaper plan with fewer minutes can cost more by the end of the month.',
            'If your list picks up often, you may not need several lines at all. One-line dialers cost much less.',
          ]}
        />
        <Toc items={TOC} />

        <section id="prices" className="scroll-mt-28">
          <h2 className={artH2}>Prices for 1, 3 and 10 people</h2>
          <p className={artP}>We read each pricing page on December 25, 2026, and took the cheapest plan that calls several people at once. Prices are in US dollars for one month, before tax, to the nearest dollar, without any discount you might negotiate.</p>
          <ArticleTable
            label="Monthly price of parallel dialers for one, three and ten people"
            head={['Tool and plan', '1 person', '3 people', '10 people', 'Lines at once']}
            rows={[
              ['GrowthDialer Pro (ours)', ...forTeams(PRO.monthly), `Up to ${LIMITS.pro.lines}`],
              ['CallCloud Parallel', ...forTeams(125), 'Up to 5'],
              ['PowerDialer.ai Standard', '$139, paid yearly', 'Not clear', 'Not clear', 'Number not given'],
              ['Trellus Power + Parallel', ...forTeams(149.99), 'Up to 5'],
              ['Salesfinity Silver', ...forTeams(200), 'Up to 5'],
              ['Autotouch', ...AUTOTOUCH, 'Up to 6'],
            ]}
          />
          <p className={artP}>Two notes on the table. PowerDialer.ai does not say whether its price is for one person or an account. One person pays $139 either way, but we cannot tell what a team pays. That price is also for a year paid at once, while the others show a price by the month. Autotouch looks the most expensive for one person, but its price includes credits for finding phone numbers and emails, and each person after the second adds $100. If you already pay for a data tool, compare the two together.</p>
          <p className={artP}>Paying for a year brings some of these down. Our Pro plan goes from {usd(PRO.monthly)} to {usd(PRO.annual)} a month, paid as {usd(PRO.annualBilled)} once. Do not do that with any dialer in your first month, ours included. You will know after three weeks if your reps still open it.</p>
        </section>

        <section id="hidden" className="scroll-mt-28">
          <h2 className={artH2}>The ones that do not show a price</h2>
          <p className={artP}>Four well-known names ask you to talk to them first. Their pages still tell you something:</p>
          <ul className={artBullets}>
            <li><strong>Orum</strong> includes a parallel dialer and unlimited dials, and sells from nine seats up. The free trial stops at 500 dials.</li>
            <li><strong>Nooks</strong> gives a custom quote. The page names no seat minimum and no trial.</li>
            <li><strong>Kixie</strong> calls up to four lines at once on its multi-line plan. The page has no prices, but there is a 7-day trial without a card.</li>
            <li><strong>JustCall</strong> publishes its smaller plans. The one with multi-line dialing, SalesPro, is a custom quote for two people or more.</li>
          </ul>
          <p className={artP}>You will find figures for these on other sites. Most do not say where the number came from, so we have not repeated them. If you want a quote, ask for the total for your team for twelve months, in writing, with the add-ons you saw in the demo.</p>
        </section>

        <section id="minutes" className="scroll-mt-28">
          <h2 className={artH2}>Minutes can change the order</h2>
          <p className={artP}>Take a rep who is on the phone for two hours a day, 21 days a month. That is 2,520 minutes. Here is what happens to it:</p>
          <ArticleTable
            label="What 2,520 minutes a month does on each plan"
            head={['Plan', 'What is included', 'At 2,520 minutes']}
            rows={[
              ['CallCloud Parallel', 'Unlimited, US and Canada', 'Nothing extra'],
              ['GrowthDialer Pro', `${LIMITS.pro.callMinutes.toLocaleString('en-US')} minutes a person, US and Canada`, 'Nothing extra'],
              ['PowerDialer.ai Standard', '2,000 minutes, then $10 for each 100', 'About $60 extra'],
              ['Autotouch Starter', '5,000 credits, 2 for each minute of talking', '5,040 credits, so all of them and a few more'],
              ['Salesfinity Silver', 'Unlimited dials within fair use, US only', 'Ask what fair use means'],
              ['Trellus Power + Parallel', 'Fair use, no number given', 'Ask what fair use means'],
            ]}
          />
          <p className={artP}>So the $139 plan is nearer $199 for this rep. On Autotouch, the calls alone would use up the credits you wanted for finding phone numbers.</p>
          <p className={artP}>“Unlimited” deserves a question too. CallCloud’s page says it has no cap and no fair-use rule. Others do, so ask for the number of minutes or dials at which somebody from their side gets in touch.</p>
        </section>

        <section id="step" className="scroll-mt-28">
          <h2 className={artH2}>What the extra lines cost you</h2>
          <p className={artP}>Most of these companies also sell a one-line dialer. The gap between the two is what you really pay for calling several people at once:</p>
          <ArticleTable
            label="Price of one line against several lines"
            head={['Tool', 'One line', 'Several lines', 'Difference']}
            rows={[
              ['Trellus', '$99.99', '$149.99', '$50'],
              ['CallCloud', '$60', '$125', '$65'],
              ['GrowthDialer, from Starter', usd(STARTER.monthly), usd(PRO.monthly), usd(PRO.monthly - STARTER.monthly)],
              ['PowerDialer.ai, paid yearly', '$15', '$139', '$124'],
            ]}
          />
          <p className={artP}>Say a rep costs you $30 an hour. A step of {usd(PRO.monthly - STARTER.monthly)} pays for itself once it saves a little over two hours in a month. If your rep spends half the day listening to ringing, that can take a day or two. If one call in four is answered, it may never happen, because the rep is already talking.</p>
          <p className={artP}>Count it before you buy. For one day, write down how long your reps spend talking and how long they spend waiting. <Link href="/blog/parallel-dialer-vs-power-dialer">This page helps you decide between one line and several</Link>.</p>
        </section>

        <section id="ask" className="scroll-mt-28">
          <h2 className={artH2}>Six questions before you pay</h2>
          <ul className={artBullets}>
            <li><strong>What is the smallest number of seats?</strong> With nine as the minimum, a team of three pays for six empty chairs.</li>
            <li><strong>Do voicemails and unanswered calls use up my minutes?</strong> Autotouch says no. Many pages do not say.</li>
            <li><strong>How many phone numbers come with it?</strong> Several lines put more calls on each number, and a number that is used too much <Link href="/blog/cold-calling-connect-rates-2027#number">starts to show up as spam</Link>.</li>
            <li><strong>Which parts of the demo are add-ons?</strong> Coaching, CRM connections and transcripts are often sold apart.</li>
            <li><strong>Can I leave after one month?</strong> If not, ask what happens when a rep quits in month three.</li>
            <li><strong>Can I hear it on my own phone?</strong> Have it call you with several lines on, say hello, and count until the rep speaks. A long gap costs more than any price on this page.</li>
          </ul>
        </section>

        <section id="which" className="scroll-mt-28">
          <h2 className={artH2}>Which one for which team</h2>
          <p className={artP}>This part is our opinion, and one of these tools is ours.</p>
          <ul className={artBullets}>
            <li><strong>One to five people, calling the US or Canada:</strong> look at GrowthDialer and CallCloud first. The prices are close. CallCloud has unlimited minutes, connects to your CRM today and lets you try all five lines for three business days. We cost less, and transcripts and an AI receptionist for missed calls are in the plan, but leads go in and out as CSV files for now.</li>
            <li><strong>You need phone numbers as well as a dialer:</strong> price Autotouch against the dialer and the data tool you would buy otherwise.</li>
            <li><strong>Nine people or more, with a manager coaching live:</strong> get quotes from Orum and Nooks. That is what they are built for, and live coaching is not in GrowthDialer yet.</li>
            <li><strong>You call people who asked to hear from you:</strong> buy a one-line dialer. Ours starts at {usd(STARTER.monthly)}, or {usd(GROWTH.monthly)} with call summaries.</li>
          </ul>
          <p className={artP}>One thing to know about ours: the {TRIAL_DAYS}-day free trial runs on the power dialer, one call after another. Several lines open when you are on Pro, so start with a single month and test the gap after hello before you add the rest of the team.</p>
        </section>

        <section id="faq" className="scroll-mt-28">
          <h2 className={artH2}>Questions people ask</h2>
          <FaqStatic
            items={[
              { q: 'Is there a free parallel dialer?', a: 'We found no free plan with several lines on the pages we read. There are trials. CallCloud gives you three business days with all five lines, Salesfinity and Kixie seven days, JustCall 14 days, Orum 500 dials, and Autotouch 50 credits, which is 25 minutes of talking.' },
              { q: 'Are multi-line dialers legal?', a: 'They are used legally every day, but rules apply: do-not-call lists, calling hours, consent for some mobile numbers, and a limit on calls where nobody is there when the person answers. It depends on who you call and from where, so check your own case with a lawyer.' },
              { q: 'Why are parallel dialers more expensive than power dialers?', a: 'They place several calls for every conversation and have to tell a person from a voicemail in a moment. Both cost the company more to run. Part of it is also simply that teams who need it will pay for it.' },
              { q: 'Does everyone on the team need it?', a: 'No. Give it to the people who call cold lists all day. Someone who makes ten calls between meetings is better off with one line, if the vendor lets you mix plans. Ask, because not all of them do.' },
            ]}
          />
        </section>

        <section id="sources" className="scroll-mt-28">
          <h2 className={artH2}>Where the prices come from</h2>
          <p className={artP}>
            Each tool’s own page, read on December 25, 2026:{' '}
            {SOURCES.map((s, i) => (
              <span key={s.name}>{i > 0 && ', '}<a href={s.url} target="_blank" rel="nofollow noopener">{s.name}</a></span>
            ))}
            . Ours are <Link href="/pricing">on our pricing page</Link>. If one has changed, <Link href="/contact-sales">tell us</Link> and we will correct it.
          </p>
        </section>

        <AuthorCard />
        <RelatedPosts
          posts={[
            { slug: 'parallel-dialer-vs-power-dialer', title: 'Parallel dialer or power dialer?', excerpt: 'How to choose for your list, and the rule about abandoned calls.' },
            { slug: 'how-parallel-dialing-works', title: 'How parallel dialing works', excerpt: 'What happens on each line, and how many to start with.' },
          ]}
        />
        <ArticleCta />
      </div>
    </ArticleShell>
  );
}
