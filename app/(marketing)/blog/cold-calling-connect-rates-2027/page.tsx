import type { Metadata } from 'next';
import Link from 'next/link';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import {
  ArticleCta,
  ArticleHeader,
  ArticleJsonLd,
  ArticleShell,
  AuthorCard,
  KeyTakeaways,
  RelatedPosts,
  Toc,
  artBullets,
  artH2,
  artP,
} from '../article-shell';

const SLUG = 'cold-calling-connect-rates-2027';
const TITLE = 'What moves cold call pick-up rates in 2027';
const DESCRIPTION = 'Why fewer people answer, how to find out if it is your number, your hours or your list, and what to change first.';
const PUBLISHED = '2026-12-18T00:00:00Z';
const MODIFIED = '2026-12-25T00:00:00Z';

export const metadata: Metadata = withShareMeta({
  title: 'Cold Call Pick-Up Rates in 2027',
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
  { id: 'count', title: 'First, agree on what you count' },
  { id: 'number', title: 'Is it your number?' },
  { id: 'local', title: 'Do local numbers help?' },
  { id: 'hours', title: 'Is it the hour?' },
  { id: 'list', title: 'Is it the list?' },
  { id: 'parallel', title: 'What a parallel dialer changes' },
  { id: 'monday', title: 'What to do on Monday' },
];

export default function Page() {
  return (
    <ArticleShell>
      <ArticleJsonLd title={TITLE} description={DESCRIPTION} slug={SLUG} datePublished={PUBLISHED} dateModified={MODIFIED} />
      <ArticleHeader
        category="Outbound strategy"
        title={TITLE}
        lede="Pick-ups are down, and the script gets the blame. But the script only starts once somebody has said hello. Look at these three things first."
        date="Updated December 25, 2026"
        readTime="5 min read"
      />

      <div className="pm-container-narrow max-w-3xl pb-24">
        <KeyTakeaways
          items={[
            'Split your pick-up rate by <strong>number, hour and list</strong>. The average of all three tells you nothing you can act on.',
            'If one number does much worse than the others, <strong>it probably shows up as spam</strong>. Rest it and register it.',
            'Old lists do more damage than bad hours. <strong>Write down where each lead came from</strong> and stop buying from the worst source.',
            'A parallel dialer gives you more conversations in an hour. It does not make anybody more likely to answer.',
          ]}
        />
        <Toc items={TOC} />

        <section id="count" className="scroll-mt-28">
          <h2 className={artH2}>First, agree on what you count</h2>
          <p className={artP}>Two reps can report 12% and 4% from the same calls. One counted everyone who answered, receptionists and wrong numbers included. The other counted only the person they were trying to reach.</p>
          <p className={artP}>Use the second one: conversations with the right person, divided by calls made. Keep the first beside it, because the difference between them shows how good your phone numbers are.</p>
          <p className={artP}>You will not find an average to aim for here. Published ones disagree with each other, mostly because each counts something different. Your own rate last month is a better thing to beat.</p>
        </section>

        <section id="number" className="scroll-mt-28">
          <h2 className={artH2}>Is it your number?</h2>
          <p className={artP}>Phone companies in the US use software that guesses which calls are spam. It looks at how many calls a number makes, how short they are, and how often people block it. A new number that makes hundreds of short calls a day looks like a robot, even when a careful person is dialing.</p>
          <p className={artP}>You will not be told. Your dialer says “no answer” and the call log looks normal. The sign is one number that slides while the others hold, so compare them side by side every week.</p>
          <p className={artP}>When you find one:</p>
          <ul className={artBullets}>
            <li>Stop calling from it for a while and spread its calls over your other numbers.</li>
            <li>Call your own mobile from it, on more than one network, and look at what the screen says.</li>
            <li>Register it. In the US the <a href="https://blog.hiya.com/dont-pay-a-vendor-to-register-your-phone-numbers-across-carriers-use-free-caller-registry" target="_blank" rel="noopener noreferrer">Free Caller Registry</a> passes your numbers to the companies behind the labels at AT&amp;T, Verizon and T-Mobile. It is free, and it does not promise a clean label.</li>
            <li>Do not swap numbers every few days to stay ahead of the label. People who call back reach nobody, and the new number starts with no history.</li>
          </ul>
          <p className={artP}>In GrowthDialer you see pick-ups for every number you own, and each one stops at 100 calls a day. Nobody publishes a safe number of calls. We chose 100 to be careful.</p>
        </section>

        <section id="local" className="scroll-mt-28">
          <h2 className={artH2}>Do local numbers help?</h2>
          <p className={artP}>Often, a little. People look at an area code they know for a second longer. Many have also learned that an unknown local number is somebody selling.</p>
          <p className={artP}>It only works if the number is yours and somebody answers when it is called back. Ten area codes are ten numbers to register, watch and answer. For a small team, two or three that are looked after will do better than twenty that are not.</p>
          <p className={artP}>Showing a number that is not yours is something else. It can break the law, and <Link href="/blog/cold-call-compliance-check#caller-id">the caller ID rules are here</Link>.</p>
        </section>

        <section id="hours" className="scroll-mt-28">
          <h2 className={artH2}>Is it the hour?</h2>
          <p className={artP}>Every “best time to call” chart is an average of people who have nothing in common. A restaurant owner is busy when an accountant is free.</p>
          <p className={artP}>Make your own. Put the days across the top and the hours down the side, always in the other person’s time, and fill in how many picked up out of how many you called. After three or four weeks you will see blocks worth keeping. Ignore any box with fewer than about fifty calls in it, because two lucky pick-ups will fool you.</p>
          <p className={artP}>Sort your list by where the person is, not by the head office. A company in New York can have a buyer in Phoenix, and your 9 AM is their 7.</p>
        </section>

        <section id="list" className="scroll-mt-28">
          <h2 className={artH2}>Is it the list?</h2>
          <p className={artP}>If you can fix one thing this quarter, fix this. Main switchboards, dead numbers and people who changed jobs pull down every rate you measure, and no dialer can repair them.</p>
          <ul className={artBullets}>
            <li>Save the source with every lead. After a month, compare the sources. One is usually much worse than the rest, and you are paying for it.</li>
            <li>Keep mobiles, direct lines and switchboards apart. A switchboard call needs a different opening.</li>
            <li>When a rep marks “wrong number”, take that number out the same day.</li>
            <li>Decide how many times you will try one person, and stop there. Six calls to someone who never answers cost you more in spam reports than they bring back.</li>
          </ul>
        </section>

        <section id="parallel" className="scroll-mt-28">
          <h2 className={artH2}>What a parallel dialer changes</h2>
          <p className={artP}>It rings several people and gives you the first one who answers, so you spend less of the hour listening to ringing. That is the whole gain, and on a list where few people answer it is a big one.</p>
          <p className={artP}>Your pick-up rate itself may fall a little. You get through the weaker part of the list faster, and a short silence after hello makes some people hang up. So judge it by conversations in an hour.</p>
          <p className={artP}>It also puts more calls on each number you own, which brings you back to the spam labels. <Link href="/blog/parallel-dialer-vs-power-dialer">We compare the two dialers here</Link>.</p>
        </section>

        <section id="monday" className="scroll-mt-28">
          <h2 className={artH2}>What to do on Monday</h2>
          <ul className={artBullets}>
            <li>Pull last month’s calls. Work out conversations per call for each number you call from.</li>
            <li>Rest the worst number and register all of them.</li>
            <li>Do the same sum for each list source. Pause the worst one.</li>
            <li>Start the day-and-hour table and leave it alone for three weeks.</li>
            <li>Only then open the script.</li>
          </ul>
        </section>

        <AuthorCard />
        <RelatedPosts
          posts={[
            { slug: 'parallel-dialer-vs-power-dialer', title: 'Parallel dialer or power dialer?', excerpt: 'How to choose for your list, with a cost example.' },
            { slug: 'cold-call-compliance-check', title: 'Is this cold call allowed?', excerpt: 'Do-not-call lists, hours, recording and caller ID, with the rules linked.' },
          ]}
        />
        <ArticleCta />
      </div>
    </ArticleShell>
  );
}
