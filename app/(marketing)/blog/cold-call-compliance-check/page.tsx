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

const SLUG = 'cold-call-compliance-check';
const TITLE = 'Is this cold call allowed? A one-hour check';
const DESCRIPTION = 'Do-not-call lists, calling hours, recording consent and caller ID in the US, the UK and Australia, with links to the rules. General information, not legal advice.';
const PUBLISHED = '2026-12-18T00:00:00Z';
const MODIFIED = '2026-12-25T00:00:00Z';

export const metadata: Metadata = withShareMeta({
  title: 'Is This Cold Call Allowed? A Checklist',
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
  { id: 'who', title: 'Who are you calling?' },
  { id: 'lists', title: 'Do-not-call lists' },
  { id: 'hours', title: 'Calling hours' },
  { id: 'recording', title: 'Recording' },
  { id: 'caller-id', title: 'Caller ID' },
  { id: 'stop', title: 'When someone says stop' },
  { id: 'records', title: 'What to keep' },
  { id: 'hour', title: 'The one-hour check' },
];

export default function Page() {
  return (
    <ArticleShell>
      <ArticleJsonLd title={TITLE} description={DESCRIPTION} slug={SLUG} datePublished={PUBLISHED} dateModified={MODIFIED} />
      <ArticleHeader
        category="Dialer mechanics"
        title={TITLE}
        lede="Most trouble starts small: a list nobody checked, a call at the wrong hour, a “please don’t call again” that stayed in the notes. Here is what to look at before you make more calls."
        date="Updated December 25, 2026"
        readTime="6 min read"
      />

      <div className="pm-container-narrow max-w-3xl pb-24">
        <KeyTakeaways
          items={[
            'Check every list against the <strong>national do-not-call register</strong> of each country you call, and again every month.',
            'The clock that counts is <strong>the other person’s</strong>.',
            'Say that you record, <strong>at the start of every recorded call</strong>.',
            'Call from a number that is yours and that <strong>somebody answers</strong>.',
          ]}
        />
        <Toc items={TOC} />
        <p className={artP}>This is general information, not legal advice, and it is not complete. Rules change, and they depend on what you sell and to whom. Have a lawyer in each country look at how you call.</p>

        <section id="who" className="scroll-mt-28">
          <h2 className={artH2}>Who are you calling?</h2>
          <p className={artP}>Open your list and count. Which countries and which US states? How many are mobiles? How many are companies, and how many are one person working alone?</p>
          <p className={artP}>That last question matters more than it seems. Rules for calling a business are often lighter, but a freelancer’s mobile may be protected like any private number. In the UK, sole traders and some partnerships are treated as individuals.</p>
        </section>

        <section id="lists" className="scroll-mt-28">
          <h2 className={artH2}>Do-not-call lists</h2>
          <p className={artP}><strong>United States.</strong> The FTC runs the National Do Not Call Registry. Telemarketers must check against a copy <a href="https://www.ftc.gov/business-guidance/resources/complying-telemarketing-sales-rule" target="_blank" rel="noopener noreferrer">no more than 31 days old</a>. Most calls to businesses are exempt from the FTC’s rule. Some states have lists and rules of their own.</p>
          <p className={artP}><strong>United Kingdom.</strong> There are two: the Telephone Preference Service for people and the Corporate TPS for organisations. You may not make a marketing call to a number on either one unless they have told you that you may. <a href="https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guide-to-pecr/electronic-and-telephone-marketing/telephone-marketing/" target="_blank" rel="noopener noreferrer">The ICO explains it here</a>.</p>
          <p className={artP}><strong>Australia.</strong> You send your list to the Do Not Call Register to be “washed”. <a href="https://www.donotcall.gov.au/industry/industry-faqs/" target="_blank" rel="noopener noreferrer">The result protects you for 30 days</a>, then you wash it again.</p>
          <p className={artP}>GrowthDialer checks your own do-not-call list before a call. It does not check the national ones for you.</p>
        </section>

        <section id="hours" className="scroll-mt-28">
          <h2 className={artH2}>Calling hours</h2>
          <ArticleTable
            label='Calling hours by place'
            head={['Where', 'Hours, in their local time']}
            rows={[
              ['United States, federal', '8 AM to 9 PM'],
              ['Florida', '8 AM to 8 PM, and three calls in 24 hours at most on the same subject'],
              ['Australia', 'Weekdays 9 AM to 8 PM, Saturdays 9 AM to 5 PM. No Sundays or national holidays'],
              ['United Kingdom', 'No fixed hours in law. Early and late calls bring complaints'],
            ]}
          />
          <p className={artP}>Sources: <a href="https://www.law.cornell.edu/cfr/text/47/64.1200" target="_blank" rel="noopener noreferrer">US federal rule</a>, <a href="https://m.flsenate.gov/statutes/501.616" target="_blank" rel="noopener noreferrer">Florida</a>, <a href="https://www.donotcall.gov.au/industry/industry-overview/industry-standards" target="_blank" rel="noopener noreferrer">Australia</a>. Other US states have shorter hours too, so use the strictest rule that fits.</p>
          <p className={artP}>An area code does not tell you where a mobile is. People move and keep their number. If you have an address, trust the address.</p>
        </section>

        <section id="recording" className="scroll-mt-28">
          <h2 className={artH2}>Recording</h2>
          <p className={artP}>In most US states it is enough that one person on the call knows. In about eleven, everybody has to agree. <a href="https://reporterscommittee.org/introduction-to-reporters-recording-guide" target="_blank" rel="noopener noreferrer">The Reporters Committee lists</a> California, Delaware, Florida, Illinois, Maryland, Massachusetts, Michigan, Montana, New Hampshire, Pennsylvania and Washington, and a few more for phone calls or private places. When the two of you are in different states, assume the stricter one.</p>
          <p className={artP}>In the UK a recording is personal data, so you need a reason for it and you have to tell people. In Australia it changes from state to state.</p>
          <p className={artP}>So make it a habit. Say it in the first few seconds, every time, and stop recording if they mind. Where everybody has to agree, get a yes before you record, because telling people may not be enough. Do not leave it to memory: let the dialer play the notice, or put it in the first line of the script.</p>
        </section>

        <section id="caller-id" className="scroll-mt-28">
          <h2 className={artH2}>Caller ID</h2>
          <p className={artP}>Three questions. Is the number yours? Does it lead back to your company? Does somebody answer it?</p>
          <p className={artP}>In the US you must <a href="https://www.law.cornell.edu/cfr/text/16/310.4" target="_blank" rel="noopener noreferrer">send a number with every telemarketing call</a>, and hiding who you are to mislead someone is against the law. In the UK and Australia marketing callers have to show their number as well. <a href="https://www.donotcall.gov.au/industry/industry-overview/industry-standards" target="_blank" rel="noopener noreferrer">In Australia</a> it has to work for at least 30 days after the call.</p>
        </section>

        <section id="stop" className="scroll-mt-28">
          <h2 className={artH2}>When someone says stop</h2>
          <p className={artP}>For the telemarketing calls it covers, the FCC says a request to stop must be honoured <a href="https://www.law.cornell.edu/cfr/text/47/64.1200" target="_blank" rel="noopener noreferrer">within ten business days</a>. Other rules can be stricter, so do it the same minute. It is the easiest rule to keep and the one people complain about most when you do not.</p>
          <p className={artP}>Then test it. Mark a test lead as Do Not Call and try to reach them every way a rep could: the dialer, the keypad, a fresh import of the same file, your CRM, your texting tool. If one of them lets you through, you have found your next job.</p>
        </section>

        <section id="records" className="scroll-mt-28">
          <h2 className={artH2}>What to keep</h2>
          <p className={artP}>“We always check our lists” will not help you much. A file with a date on it will. Keep:</p>
          <ul className={artBullets}>
            <li>the date of every do-not-call check, and which list it was</li>
            <li>where each list came from, and what those people agreed to</li>
            <li>your call log, with the time, the number you called from and the result</li>
            <li>every request to stop, and when you acted on it</li>
          </ul>
          <p className={artP}>In the US, telemarketers must keep records like these <a href="https://www.law.cornell.edu/cfr/text/16/310.5" target="_blank" rel="noopener noreferrer">for five years</a>. Recordings are different: decide how long you need them and delete them on time.</p>
        </section>

        <section id="hour" className="scroll-mt-28">
          <h2 className={artH2}>The one-hour check</h2>
          <p className={artP}>Take fifty calls from last week and the list they came from. Then answer these.</p>
          <ul className={artBullets}>
            <li>When was this list last checked against the national register? Can you show it?</li>
            <li>Was any of the fifty outside the permitted hours where the person was?</li>
            <li>Do you hear the recording notice at the start?</li>
            <li>Call back three of the numbers you called from. Does somebody answer?</li>
            <li>Find three people who asked you to stop. Are they blocked everywhere?</li>
            <li>If you call several people at once, how many answered calls were abandoned? <Link href="/blog/parallel-dialer-vs-power-dialer#compliance">The limits are here</Link>.</li>
          </ul>
          <p className={artP}>Whatever you could not answer is the first thing to fix. Do it again before you add a rep, a line or a country.</p>
        </section>

        <AuthorCard />
        <RelatedPosts
          posts={[
            { slug: 'parallel-dialer-vs-power-dialer', title: 'Parallel dialer or power dialer?', excerpt: 'How to choose for your list, with a cost example.' },
            { slug: 'cold-calling-connect-rates-2027', title: 'What moves cold call pick-up rates', excerpt: 'Your numbers, your hours and your list, in that order.' },
          ]}
        />
        <ArticleCta />
      </div>
    </ArticleShell>
  );
}
