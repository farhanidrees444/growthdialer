import type { Metadata } from 'next';
import Link from 'next/link';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import {
  ArticleCta,
  ArticleHeader,
  ArticleJsonLd,
  ArticleShell,
  ArticleTable,
  AuthorCard,
  KeyTakeaways,
  RelatedPosts,
  Toc,
  artBullets,
  artH2,
  artP,
} from '../article-shell';

const SLUG = 'parallel-dialer-vs-power-dialer';
const TITLE = 'Parallel dialer or power dialer?';
const DESCRIPTION = 'How to choose between calling one person at a time and several at once: the list, the rules, and a cost example to redo with your own numbers.';
const PUBLISHED = '2026-12-18T00:00:00Z';
const MODIFIED = '2026-12-25T00:00:00Z';

export const metadata: Metadata = withShareMeta({
  title: 'Parallel Dialer vs Power Dialer',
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
  { id: 'difference', title: 'What is different' },
  { id: 'power', title: 'When one at a time is better' },
  { id: 'parallel', title: 'When several at once is better' },
  { id: 'list', title: 'Will your list last?' },
  { id: 'compliance', title: 'The rule about abandoned calls' },
  { id: 'cost', title: 'What a meeting costs you' },
  { id: 'test', title: 'Try both before you decide' },
];

export default function Page() {
  return (
    <ArticleShell>
      <ArticleJsonLd title={TITLE} description={DESCRIPTION} slug={SLUG} datePublished={PUBLISHED} dateModified={MODIFIED} />
      <ArticleHeader
        category="Dialer mechanics"
        title={TITLE}
        lede="One calls the next person when you hang up. The other calls several people at once and gives you whoever answers. Your list decides which one you need, more than your team does."
        date="Updated December 25, 2026"
        readTime="6 min read"
      />

      <div className="pm-container-narrow max-w-3xl pb-24">
        <KeyTakeaways
          items={[
            '<strong>Power dialer:</strong> small lists, warm leads, callbacks, and accounts you want to read about before you talk.',
            '<strong>Parallel dialer:</strong> long cold lists where few people answer and one opening works for everybody.',
            'Two people can answer at once, and you can only talk to one. <strong>The US limits how often that may happen</strong> in the calls its rules cover.',
            'Compare them by <strong>cost per meeting</strong>. Cost per conversation can point you the wrong way.',
          ]}
        />
        <Toc items={TOC} />

        <section id="difference" className="scroll-mt-28">
          <h2 className={artH2}>What is different</h2>
          <p className={artP}>With a power dialer you hear every ring. When the call ends you say how it went, and the next person is called. You always know who is on the line before they answer.</p>
          <p className={artP}>With a parallel dialer you hear nothing until somebody picks up. The software listens to each line, drops the voicemails and connects you to the first person. You get a name and a company on the screen at the same moment as the hello. <Link href="/blog/how-parallel-dialing-works">Here is one round, step by step</Link>.</p>
          <ArticleTable
            label='Power dialer and parallel dialer compared'
            head={['', 'Power', 'Parallel']}
            rows={[
              ['Calls in an hour', 'Limited by the ringing', 'Several times more'],
              ['How fast the list runs out', 'Slowly', 'Several times faster'],
              ['Silence after hello', 'None', 'A short gap is possible'],
              ['Two people answer at once', 'Cannot happen', 'Happens, and has to be counted'],
              ['Time to read the notes', 'While it rings', 'Almost none'],
            ]}
          />
        </section>

        <section id="power" className="scroll-mt-28">
          <h2 className={artH2}>When one at a time is better</h2>
          <ul className={artBullets}>
            <li>You have a few hundred accounts, or a few thousand, and no more are coming. Each first call matters.</li>
            <li>What you say depends on who it is.</li>
            <li>The person asked you to call. They will probably answer, so more lines add nothing.</li>
            <li>The rep is new. Being dropped into a live call with no warning is a hard way to learn.</li>
          </ul>
        </section>

        <section id="parallel" className="scroll-mt-28">
          <h2 className={artH2}>When several at once is better</h2>
          <ul className={artBullets}>
            <li>The list is long, and most calls end in voicemail.</li>
            <li>The first twenty seconds are the same for everybody on it.</li>
            <li>The rep can start talking with only a name in front of them.</li>
          </ul>
          <p className={artP}>Many teams keep both. They call the cold list several at a time in the morning, and the callbacks one by one after lunch. In GrowthDialer the power dialer is in every plan, and Pro adds up to five lines.</p>
        </section>

        <section id="list" className="scroll-mt-28">
          <h2 className={artH2}>Will your list last?</h2>
          <p className={artP}>Do this sum before you buy anything. Take the people you can call, multiply by how many times you are willing to try each one, and divide by the calls your team makes in a day.</p>
          <p className={artP}>Say 6,000 people and four tries each: 24,000 calls. Two reps making 100 calls a day each will need about six months. If they make 400 a day each, the list is finished in six weeks. That is good news if you can get more names, and bad news if those 6,000 are your whole market.</p>
        </section>

        <section id="compliance" className="scroll-mt-28">
          <h2 className={artH2}>The rule about abandoned calls</h2>
          <p className={artP}>When two people answer and you are free for one, the other hears nothing, or a recording. That is an abandoned call. This is general information and not legal advice.</p>
          <p className={artP}><strong>United States.</strong> <a href="https://www.law.cornell.edu/cfr/text/16/310.4" target="_blank" rel="noopener noreferrer">The Telemarketing Sales Rule</a> counts a call as abandoned if the person is not connected to a rep within two seconds of finishing their greeting. You are protected if no more than 3% of answered calls are abandoned, counted per campaign over 30 days, and if you also let phones ring for 15 seconds or four rings, play a message with the seller’s name and number, and keep the records. <a href="https://www.law.cornell.edu/cfr/text/47/64.1200" target="_blank" rel="noopener noreferrer">The FCC has its own 3% limit</a> for telemarketing calls.</p>
          <p className={artP}><strong>United Kingdom.</strong> Many guides still quote a 3% limit here too. Ofcom took the fixed number out of its <a href="https://www.ofcom.org.uk/siteassets/resources/documents/consultations/category-1-10-weeks/7837-review-of-how-we-use-persistent-misuse-powers/summary/persistent-misuse-policy-statement.pdf" target="_blank" rel="noopener noreferrer">current policy</a>, which has applied since March 2017. It now looks at each case: how many calls were abandoned, whether a message played within two seconds, and whether the same person was called again within 72 hours.</p>
          <p className={artP}>Selling to businesses takes you out of some of these rules, but not all of them. Many “business” numbers are somebody’s own mobile. Ask any vendor, us included, to show you how many calls were abandoned last week. If they cannot, you cannot prove you were inside the limit.</p>
        </section>

        <section id="cost" className="scroll-mt-28">
          <h2 className={artH2}>What a meeting costs you</h2>
          <p className={artP}>These numbers are invented. The method is what matters, so put your own in. One rep costs $30 an hour, and each call uses 10 cents of data.</p>
          <ArticleTable
            label='Cost example with invented numbers'
            head={['Example only', 'One line', 'Three lines']}
            rows={[
              ['Calls in an hour', '40', '150'],
              ['Reach the right person', '5%', '4%'],
              ['Conversations in an hour', '2', '6'],
              ['Rep', '$30', '$30'],
              ['Dialer and calls', '$3', '$6'],
              ['Data', '$4', '$15'],
              ['Cost of the hour', '$37', '$51'],
              ['Cost of a conversation', '$18.50', '$8.50'],
            ]}
          />
          <p className={artP}>Three lines look like the clear winner. Now make the data expensive, at $1 a call. The hour costs $73 with one line and $186 with three, so a conversation costs $36.50 or $31. Most of the lead is gone.</p>
          <p className={artP}>Then suppose the rushed start costs you some meetings, and 10% of conversations become one instead of 15%. A meeting now costs about $243 with one line and $310 with three. The cheaper dialer has become the expensive one.</p>
          <p className={artP}>With cheap data and a simple opening it goes the other way. That is why it is worth ten minutes with your own numbers. For the dialer’s own price, <Link href="/blog/parallel-dialer-cost">we compared what ten tools charge</Link>.</p>
        </section>

        <section id="test" className="scroll-mt-28">
          <h2 className={artH2}>Try both before you decide</h2>
          <p className={artP}>Split one list in two at random. Call one half each way for two weeks, with the same reps swapping between them, so you are not comparing two people. Use two or three lines. Then compare what a meeting cost, and ask the reps which day they would rather repeat.</p>
          <p className={artP}>Go back to one line if you are calling the same people too soon, if fewer conversations turn into meetings, or if your numbers start to show up as spam.</p>
        </section>

        <AuthorCard />
        <RelatedPosts
          posts={[
            { slug: 'cold-calling-connect-rates-2027', title: 'What moves cold call pick-up rates', excerpt: 'Your numbers, your hours and your list, in that order.' },
            { slug: 'cold-call-compliance-check', title: 'Is this cold call allowed?', excerpt: 'Do-not-call lists, hours, recording and caller ID, with the rules linked.' },
          ]}
        />
        <ArticleCta />
      </div>
    </ArticleShell>
  );
}
