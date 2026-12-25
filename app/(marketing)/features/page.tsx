import type { Metadata } from 'next';
import { DialerDemo } from '@/components/marketing/home/DialerDemo';
import { CallHours, CallRecord, MissedCall, NumberCare, PowerList } from '@/components/marketing/home/Visuals';
import { CsvMatch, RepReport, ResultKeys } from '@/components/marketing/site/Pictures';
import { Band, EndBand, Feature, LinkList, Points, Questions, Site, Top } from '@/components/marketing/site/Site';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import { MARKETING_SITE } from '@/lib/marketing/navigation';
import { LIMITS } from '@/lib/v2/plan';

export const metadata: Metadata = withShareMeta({
  title: 'Features: Power and Parallel Dialer, AI Receptionist',
  description:
    'Everything GrowthDialer does today: power and parallel dialing, call transcripts and AI summaries, an AI Receptionist for missed calls, reports, and number health.',
  alternates: { canonical: `${MARKETING_SITE}/features` },
  openGraph: {
    title: 'GrowthDialer Features',
    description: 'Dialing, call notes, number health, and an AI Receptionist in one place.',
    url: `${MARKETING_SITE}/features`,
  },
});

const FAQS = [
  {
    q: 'Is everything on this page live today?',
    a: 'Yes. Some parts belong to a plan: calling several people at once is on Pro, and transcripts, summaries and the AI Receptionist are on Growth and Pro. Listening in on live calls, AI that places calls and CRM connections are not live yet, so they are not on this page.',
  },
  {
    q: 'What does the other person hear when several lines ring?',
    a: 'Each person hears a normal ringing call. The first one to pick up is put through to you and the other lines are ended, so call from numbers you keep for sales and leave a voicemail message ready.',
  },
  {
    q: 'Do I need a phone system?',
    a: 'No. Calls run in your browser, so a computer and a headset are enough. You choose a local number in the app and can call the same day.',
  },
  {
    q: 'What about calling rules?',
    a: 'Leads marked Do Not Call are taken out of every list, calls outside 8 AM to 9 PM are stopped when the area code tells us the lead’s local time, and every call stays in the lead’s history. These are tools, not legal advice. You stay responsible for your own consent and calling rules.',
  },
] as const;

export default function FeaturesPage() {
  return (
    <Site>
      <Top stage title="Everything here is about the next conversation" lede="GrowthDialer does one job: it gets you talking to more of the people on your list, and keeps what they said. Try it below, then see how each part works." />
      <div className="gd-stage-wrap"><div className="gd-wrap"><DialerDemo /></div></div>

      <Band id="dialing">
        <Feature
          title="Your list, one person after another"
          body="Press start and the power dialer rings the first lead. When the call ends, the next one starts. Stop when you want and it remembers where you were."
          plan="Every plan, and the free trial"
          visual={<PowerList />}
        />
        <Feature
          flip
          title="One press, and it is logged"
          body="Eight results cover how a call can end. Pick one and it is saved on the lead with the time, the length and your notes. A callback gets its own date."
          plan="Every plan"
          visual={<ResultKeys />}
        />
        <Feature
          title="Start with the file you already have"
          body="Upload a CSV and the columns are matched for you, even when they have odd names. Take your leads and calls out the same way, whenever you like."
          plan="Every plan"
          visual={<CsvMatch />}
        />
      </Band>

      <Band tone="dark" title="Five lines, one conversation" lede={`On Pro, up to ${LIMITS.pro.lines} people ring at the same time.`}>
        <Points items={[
          { title: 'The first person wins', body: 'Whoever picks up first is put through to you. The other lines end.' },
          { title: 'Voicemails are skipped', body: 'When a machine answers, that line moves on. You never sit through the greeting.' },
          { title: 'You see who it is', body: 'Name, company and earlier notes are on your screen as the call connects.' },
        ]} />
      </Band>

      <Band id="intelligence">
        <Feature
          title="The call, written down"
          body="Recorded calls come back with a transcript, a short summary and the next step. Search the transcript for a word, or press play at the moment it was said."
          plan="Growth and Pro. Recording is in every plan."
          visual={<CallRecord />}
          link={{ label: 'More about the AI', href: '/features/ai' }}
        />
        <Feature
          flip
          id="receptionist"
          title="Nobody who calls back is lost"
          body="A returned call rings in your browser, then on your own phone. If you still can’t answer, the AI Receptionist takes a message and puts it in your Inbox. English for now."
          plan={`Growth, ${LIMITS.growth.receptionistMinutes} minutes a month. Pro, ${LIMITS.pro.receptionistMinutes} minutes a month.`}
          visual={<MissedCall />}
        />
        <Feature
          title="See who is talking to people"
          body="Reports show calls, pickups and talk time for each person, and the hours when your leads answer most. Every number opens the calls behind it."
          plan="Every plan"
          visual={<RepReport />}
        />
        <div className="gd-pair scroll-mt-28" id="deliverability">
          <div><NumberCare /><h3>Rest a number before it goes bad</h3><p className="gd-body">See how often people pick up on each number you own. Each one also stops at 100 calls a day.</p></div>
          <div><CallHours /><h3>Call at a decent hour</h3><p className="gd-body">The dialer reads the area code, checks the clock there and stops calls outside 8 AM to 9 PM.</p></div>
        </div>
      </Band>

      <Questions items={FAQS} />

      <Band tight title="Read next">
        <LinkList items={[
          { title: 'Prices', body: 'What each plan opens, line by line, and what it costs for one seat.', href: '/pricing' },
          { title: 'Integrations', body: 'What connects today, what is being built, and how to ask for yours.', href: '/integrations' },
          { title: 'Roadmap', body: 'What we are working on and what already shipped.', href: '/roadmap' },
        ]} />
      </Band>
      <EndBand second={{ label: 'See the prices', href: '/pricing' }} />
    </Site>
  );
}
