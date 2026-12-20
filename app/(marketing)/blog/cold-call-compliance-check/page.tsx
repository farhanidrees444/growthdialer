import { Metadata } from "next";
import Link from "next/link";
import { MARKETING_SITE, APP_SIGNUP } from "@/lib/marketing/navigation";
import {
  ArticleFigure,
  ArticleHeader,
  ArticleJsonLd,
  ArticleShell,
  AuthorCard,
  Callout,
  KeyTakeaways,
  RelatedPosts,
  Toc,
  artH2,
  artH3,
  artList,
  artP,
} from "../article-shell";

import { withShareMeta } from "@/lib/marketing/share-metadata";
const SLUG = "cold-call-compliance-check";
const PAGE_URL = `${MARKETING_SITE}/blog/${SLUG}`;
const TITLE = "How to run a cold-call compliance check before you scale";
const SEO_TITLE = "Cold-Call Compliance Check Before You Scale";
const DESCRIPTION =
  "A practical pre-scale check for cold calling in the US, UK and Australia: DNC lists, calling hours, recording consent and caller ID. Not legal advice.";
const PUBLISHED = "2026-12-18T00:00:00Z";
const OG_IMAGE = `/blog/${SLUG}/og.png`;

export const metadata: Metadata = withShareMeta({
  title: SEO_TITLE,
  description: DESCRIPTION,
  keywords:
    "cold calling compliance, do not call registry, TPS CTPS, calling hours, call recording consent, two-party consent states, caller ID registration",
  authors: [{ name: "GrowthDialer team" }],
  alternates: { canonical: PAGE_URL },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: PAGE_URL,
    type: "article",
    publishedTime: PUBLISHED,
    modifiedTime: PUBLISHED,
    authors: ["GrowthDialer team"],
    images: [
      {
        url: OG_IMAGE,
        width: 1200,
        height: 630,
        alt: "A shield with a phone handset beside a checklist: DNC scrub, calling hours, recording notice and caller ID, all ticked.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE],
  },
});

const TOC = [
  { id: "why-now", title: "Why check before you scale" },
  { id: "map", title: "Step 1: Map who you are actually calling" },
  { id: "dnc", title: "Step 2: Do-not-call lists" },
  { id: "hours", title: "Step 3: Calling hours" },
  { id: "recording", title: "Step 4: Recording consent" },
  { id: "caller-id", title: "Step 5: Caller ID registration" },
  { id: "opt-outs", title: "Step 6: Opt-outs and your internal list" },
  { id: "dial-mode", title: "Step 7: Dial mode and abandoned calls" },
  { id: "records", title: "Step 8: Data protection and records" },
  { id: "audit", title: "A one-hour audit you can run this week" },
];

export default function ComplianceCheck() {
  return (
    <ArticleShell>
      <ArticleJsonLd title={TITLE} description={DESCRIPTION} slug={SLUG} datePublished={PUBLISHED} />
      <ArticleHeader
        category="Dialer mechanics"
        title={TITLE}
        lede="Adding reps or lines multiplies whatever your process already does, including its mistakes. This is a step-by-step check of the basics across the US, UK and Australia, written for sales leaders rather than lawyers."
        date="December 18, 2026"
        readTime="9 min read"
        wordCount={1992}
        crumb="Cold-call compliance check"
      />

      <div className="pm-container-narrow max-w-3xl pb-24">
        <ArticleFigure
          src={`/blog/${SLUG}/hero.svg`}
          alt="Illustration of a purple shield with a phone handset at its centre, next to a clipboard checklist with four ticked items: DNC scrub, calling hours, recording notice and caller ID."
          width={1200}
          height={630}
          priority
        />

        <Callout tone="amber" title="This is not legal advice">
          This article is general information to help you ask better questions. It is not legal advice, it
          isn’t complete, and rules change. Telemarketing law depends on who you call, where they are, what
          you sell and how your calls are placed. Before scaling, have a qualified lawyer in each market you
          call review your process.
        </Callout>

        <KeyTakeaways
          items={[
            "Start by mapping your list: countries, states, mobiles versus landlines, and businesses versus sole traders.",
            "Scrub against the national do-not-call list for each country and your own internal list, on a schedule.",
            "Queue by the prospect’s local time and apply the strictest calling-hours rule that covers them.",
            "Disclose recording on every call. It is the simplest way to cover all-party consent states and privacy rules.",
            "Present a real, registered caller ID that you own and that rings back to you.",
          ]}
        />

        <Toc items={TOC} />

        <p className={artP}>
          Compliance problems in outbound rarely start with someone deciding to break the rules. They start with
          a list imported in a hurry, a time-zone column nobody checked, or an opt-out written in a rep’s notes
          and never acted on. At ten calls a day those slips are rare and easy to fix. At a few thousand calls a
          day across a growing team, the same slip repeats hundreds of times before anyone notices. That is why
          the right moment to check your process is before you add reps, lines or new markets, not after the
          first complaint arrives.
        </p>

        <section id="why-now" className="scroll-mt-28">
          <h2 className={artH2}>Why check before you scale</h2>
          <p className={artP}>
            Penalties for telemarketing violations in the US can be calculated per call, and private lawsuits
            under the TCPA and state laws are common. In the UK, the Information Commissioner’s Office regularly
            fines companies for unsolicited marketing calls. Australia’s regulator, the ACMA, enforces its rules
            too. The exact exposure depends on the facts, but the pattern is consistent: the larger the volume,
            the larger the consequence of a repeated error.
          </p>
          <p className={artP}>
            There is a commercial case as well. The habits that keep you compliant (clean lists, sensible hours,
            honest caller ID, fast opt-outs) are the same ones that protect your number reputation and your brand.
          </p>
        </section>

        <ArticleFigure
          src={`/blog/${SLUG}/compliance-gates.svg`}
          alt="Process diagram with five numbered gates in a row: DNC scrub against the national registry and your own list; calling window in the prospect’s local time with the strictest rule winning; consent check by number type, region and dial mode; recording notice on every call; and caller ID that is registered, owned and rings back. A note below says records that fail any gate are suppressed and logged. The diagram is labelled as a process illustration, not legal advice."
          width={1200}
          height={640}
          caption="A process illustration, not legal advice. Every record should clear every gate."
        />

        <section id="map" className="scroll-mt-28">
          <h2 className={artH2}>Step 1: Map who you are actually calling</h2>
          <p className={artP}>
            Most rules hinge on facts about the person you call, so start there. Export your current list and
            answer these questions with numbers, not guesses:
          </p>
          <ul className={`${artList} list-disc pl-5 marker:text-violet-600`}>
            <li className="pm-body pl-1">Which countries are the numbers in? Which US states or Australian states?</li>
            <li className="pm-body pl-1">How many are mobiles versus landlines or direct business lines?</li>
            <li className="pm-body pl-1">
              Are you calling companies, or people who might count as consumers (sole traders, freelancers,
              small business owners on personal phones)?
            </li>
            <li className="pm-body pl-1">Where did each record come from, and what, if anything, did the person agree to?</li>
          </ul>
          <p className={artP}>
            A “B2B list” is often less B2B than it looks. Many direct dials are personal mobiles, and in the UK
            sole traders and some partnerships are treated like individuals for marketing calls. Knowing the
            make-up of your list tells you which of the following steps matter most.
          </p>
        </section>

        <section id="dnc" className="scroll-mt-28">
          <h2 className={artH2}>Step 2: Do-not-call lists</h2>
          <h3 className={artH3}>United States</h3>
          <p className={artP}>
            The National Do Not Call Registry is run by the FTC. Under the Telemarketing Sales Rule, sellers and
            telemarketers covered by the rule must access the registry and remove registered numbers, refreshing
            that scrub at least every 31 days. Calls to businesses are largely outside the registry rules, but that
            exemption covers calls to a business, not to a personal mobile that happens to belong to someone who
            works at one. Some states also maintain their own do-not-call lists or rules, so check each state
            you call.
          </p>
          <h3 className={artH3}>United Kingdom</h3>
          <p className={artP}>
            Under PECR, you generally can’t make unsolicited marketing calls to numbers registered with the
            Telephone Preference Service (TPS) or, for organisations, the Corporate TPS (CTPS), unless that person
            or organisation has told you they don’t object to your calls. Screen lists against both before calling
            and re-screen regularly, because new registrations take effect after a short period. Keep your own
            suppression list alongside them.
          </p>
          <h3 className={artH3}>Australia</h3>
          <p className={artP}>
            The Do Not Call Register is administered by the ACMA. Telemarketers can submit lists for “washing”
            against the register, and a washed result is only treated as current for a limited time, so washing
            has to be repeated for ongoing campaigns. Check the ACMA’s current guidance on which numbers can be
            registered and how the rules apply to calls made to businesses.
          </p>
        </section>

        <section id="hours" className="scroll-mt-28">
          <h2 className={artH2}>Step 3: Calling hours</h2>
          <p className={artP}>
            Calling-hour rules apply to the time where the person you call is, not where your reps sit. That
            sounds obvious, yet it is where many teams slip, especially with lists sorted by company HQ.
          </p>
          <ul className={`${artList} list-disc pl-5 marker:text-violet-600`}>
            <li className="pm-body pl-1">
              <strong>US:</strong> federal rules restrict telephone solicitations to between 8am and 9pm in the
              called party’s local time. Several states go further. Florida, for example, limits covered calls to
              8am to 8pm and caps how many can be made to the same person on the same subject in 24 hours; some
              states also restrict Sundays or holidays. Use the strictest rule that applies.
            </li>
            <li className="pm-body pl-1">
              <strong>Australia:</strong> the telemarketing industry standard sets permitted hours (broadly
              weekdays 9am to 8pm and Saturdays 9am to 5pm, with no calls on Sundays or national public holidays).
              Confirm how it applies to your calls.
            </li>
            <li className="pm-body pl-1">
              <strong>UK:</strong> there are no fixed statutory calling hours of the same kind, but calls at
              unreasonable times invite complaints, and complaints feed regulators’ attention.
            </li>
          </ul>
          <p className={artP}>
            A practical tip: don’t rely on area codes alone to work out a mobile’s time zone. People move and
            keep their numbers. Where you have an address or company location for the contact, use it, and set
            your dialer’s window conservatively where the two disagree.
          </p>
        </section>

        <section id="recording" className="scroll-mt-28">
          <h2 className={artH2}>Step 4: Recording consent</h2>
          <p className={artP}>
            Recording calls is invaluable for coaching, and AI transcripts and summaries depend on it. It also
            brings its own rules.
          </p>
          <p className={artP}>
            In the US, federal law and most states allow recording with the consent of one party to the call.
            A number of states require the consent of everyone on the call. California, Florida, Illinois,
            Maryland, Massachusetts, Montana, New Hampshire, Pennsylvania and Washington are commonly listed,
            and several others have their own nuances. When a call crosses state lines it is often unclear which
            law applies, so the safe habit is to treat every call as if all-party consent is needed.
          </p>
          <p className={artP}>
            In the UK, recording involves processing personal data under UK GDPR, so you need a lawful basis and
            you need to tell people. In Australia, the rules vary between states and federal law, and the
            common practice is to tell the other party at the start of the call.
          </p>
          <p className={artP}>
            The simplest approach covers all three markets: a short, clear disclosure at the start of every
            recorded call, and a way to stop recording if someone objects. If you use a dialer that records and
            transcribes automatically, GrowthDialer included, make sure the disclosure is part of the script
            rather than something reps remember to say.
          </p>
        </section>

        <section id="caller-id" className="scroll-mt-28">
          <h2 className={artH2}>Step 5: Caller ID registration</h2>
          <p className={artP}>
            Caller ID is both a legal requirement and a deliverability issue.
          </p>
          <ul className={`${artList} list-disc pl-5 marker:text-violet-600`}>
            <li className="pm-body pl-1">
              <strong>US:</strong> telemarketing calls must transmit caller ID, and the Truth in Caller ID Act
              prohibits misleading caller ID with intent to defraud or cause harm. Carriers authenticate calls
              under STIR/SHAKEN, and you can register outbound numbers through the Free Caller Registry, which
              feeds the analytics engines behind many spam labels.
            </li>
            <li className="pm-body pl-1">
              <strong>UK:</strong> Ofcom expects calls to carry a valid, dialable number that has been allocated
              and that the caller is entitled to use, and PECR requires marketing callers to display their number.
            </li>
            <li className="pm-body pl-1">
              <strong>Australia:</strong> telemarketing calls must not hide caller ID. Present a number that
              identifies your business.
            </li>
          </ul>
          <p className={artP}>
            In every market, the test is the same: is this a number you own, that identifies your business, and
            that someone answers? If you use local presence, apply that test to every number in the pool.
          </p>
        </section>

        <section id="opt-outs" className="scroll-mt-28">
          <h2 className={artH2}>Step 6: Opt-outs and your internal list</h2>
          <p className={artP}>
            An opt-out that isn’t acted on is one of the most avoidable compliance failures. In the US, sellers
            must keep an internal do-not-call list and honour requests within a set period; the FCC’s current
            rules require revocations of consent to be honoured within 10 business days. The UK and Australia
            similarly expect you to stop calling people who ask.
          </p>
          <p className={artP}>What good looks like:</p>
          <ul className={`${artList} list-disc pl-5 marker:text-violet-600`}>
            <li className="pm-body pl-1">A single “do not call” disposition that reps can apply in one click during or after the call.</li>
            <li className="pm-body pl-1">That disposition immediately removes the number from every queue, not just the current campaign.</li>
            <li className="pm-body pl-1">The suppression syncs to your CRM and any other tool that can place calls or send messages.</li>
            <li className="pm-body pl-1">Imports are checked against the suppression list, so a re-bought list can’t bring old numbers back.</li>
          </ul>
          <p className={artP}>
            In GrowthDialer, the Do Not Call disposition flags the lead, and flagged leads are excluded from dial
            queues. Whatever tool you use, test it: mark a test record as do-not-call, then try to dial it from
            every path a rep could use.
          </p>
        </section>

        <section id="dial-mode" className="scroll-mt-28">
          <h2 className={artH2}>Step 7: Dial mode and abandoned calls</h2>
          <p className={artP}>
            If you plan to move to a parallel or predictive dialer, add one more check. When more than one person
            answers and only one rep is free, the others become abandoned calls. The US and UK both limit how many
            of those you can create, require a short message when it happens, and expect you to measure it.
            The details, including how answering-machine detection errors count, are in our{" "}
            <Link href="/blog/parallel-dialer-vs-power-dialer" className="font-semibold text-violet-700 hover:underline">
              parallel vs power dialer guide
            </Link>
            . Dial mode can also affect which consent rules apply to calls to mobiles, so raise it explicitly
            with your adviser.
          </p>
        </section>

        <section id="records" className="scroll-mt-28">
          <h2 className={artH2}>Step 8: Data protection and the records you keep</h2>
          <p className={artP}>
            Telemarketing rules are only half the picture. In the UK and Europe, a list of named business
            contacts is personal data. Calling them usually relies on legitimate interests, which means doing a
            short balancing assessment, being able to explain where you got the data, and telling people about
            it in your privacy notice. If someone asks what you hold on them or where it came from, you need an
            answer. Australia’s Privacy Act sets its own expectations for larger businesses, and several US states
            now have general privacy laws worth checking.
          </p>
          <p className={artP}>
            The other half is evidence. If a regulator, a customer or a plaintiff’s lawyer asks how a call
            happened, “we always scrub” is much weaker than a dated record showing which list was scrubbed,
            against which register, on which day. Keep:
          </p>
          <ul className={`${artList} list-disc pl-5 marker:text-violet-600`}>
            <li className="pm-body pl-1">Dated records of each do-not-call scrub or wash, per list.</li>
            <li className="pm-body pl-1">The source of every list and, where it exists, the consent record behind each number.</li>
            <li className="pm-body pl-1">Call logs with time, caller ID used and outcome, kept for as long as your adviser recommends.</li>
            <li className="pm-body pl-1">A history of opt-out requests and when each was applied.</li>
            <li className="pm-body pl-1">Your written calling policy, with a version date, so you can show what reps were told to do.</li>
          </ul>
          <p className={artP}>
            Recordings are part of this too. Decide how long you keep them and who can listen, and delete them
            on schedule. Keeping every recording forever is a data protection risk of its own.
          </p>
        </section>

        <section id="audit" className="scroll-mt-28">
          <h2 className={artH2}>A one-hour audit you can run this week</h2>
          <p className={artP}>
            You don’t need a big project to get a clear picture. Block an hour, pull a sample of 50 recent calls
            and the list they came from, and answer these:
          </p>
          <ul className={`${artList} list-disc pl-5 marker:text-violet-600`}>
            <li className="pm-body pl-1">When was each list last scrubbed against the relevant national register, and is there a record of it?</li>
            <li className="pm-body pl-1">Were any of the 50 calls placed outside the permitted window in the prospect’s local time?</li>
            <li className="pm-body pl-1">Do the recordings you can hear include a recording disclosure near the start?</li>
            <li className="pm-body pl-1">Is every caller ID used in the sample owned, registered where possible, and answered on callback?</li>
            <li className="pm-body pl-1">Pick three past opt-outs. Are those numbers blocked in every tool that can contact them?</li>
            <li className="pm-body pl-1">If you use parallel dialing, what was last month’s abandoned-call rate per campaign?</li>
            <li className="pm-body pl-1">Who owns compliance on the team, and where is the process written down?</li>
          </ul>
          <p className={artP}>
            Anything you can’t answer is your first fix. Write the process down, give it an owner, and repeat
            the audit before each step up in volume: new reps, more lines, or a new country.
          </p>
          <p className={artP}>
            Compliance isn’t the exciting part of outbound, but it is the part that lets everything else keep
            running. If you’re setting up a new calling process and want recording, dispositions and do-not-call
            handling in one place,{" "}
            <a href={APP_SIGNUP} className="font-semibold text-violet-700 hover:underline">
              GrowthDialer offers a 7-day free trial with no card
            </a>
            . Run the audit above on it before you commit.
          </p>
        </section>

        <AuthorCard />

        <RelatedPosts
          posts={[
            {
              slug: "parallel-dialer-vs-power-dialer",
              title: "Parallel dialer vs power dialer: which one your team should use",
              excerpt: "Honest trade-offs, team size, compliance and an illustrative cost-per-connect example.",
            },
            {
              slug: "cold-calling-connect-rates-2027",
              title: "Cold calling connect rates in 2027: what actually moves them",
              excerpt: "Number reputation, spam labels, local presence, timing and list quality, plus a checklist.",
            },
          ]}
        />
      </div>
    </ArticleShell>
  );
}
