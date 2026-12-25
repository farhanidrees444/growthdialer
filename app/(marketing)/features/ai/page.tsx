import type { Metadata } from 'next';
import { CallRecord, MissedCall } from '@/components/marketing/home/Visuals';
import { Band, EndBand, Feature, Points, Questions, Site, Top } from '@/components/marketing/site/Site';
import { withShareMeta } from '@/lib/marketing/share-metadata';
import { MARKETING_SITE } from '@/lib/marketing/navigation';
import { LIMITS } from '@/lib/v2/plan';

export const metadata: Metadata = withShareMeta({
  title: 'AI Call Transcripts, Summaries & Receptionist',
  description:
    'What the AI in GrowthDialer does: transcripts and summaries of recorded calls, and an AI Receptionist that takes a message when you miss a call. On Growth and Pro.',
  alternates: { canonical: `${MARKETING_SITE}/features/ai` },
  openGraph: {
    title: 'GrowthDialer AI Platform',
    description: 'AI that writes up the calls you made and answers the ones you missed.',
    url: `${MARKETING_SITE}/features/ai`,
  },
});

const FAQS = [
  {
    q: 'Can the AI make calls for me?',
    a: 'Not today. The AI answers calls you miss and writes up calls you made. AI that places calls on its own is on the roadmap.',
  },
  {
    q: 'What do I need for a transcript?',
    a: 'A recording. You turn recording on in Settings and choose if the other person hears a notice. Calls over 30 seconds are kept, and on Growth and Pro each one is written up after you hang up.',
  },
  {
    q: 'Can I check what the AI wrote?',
    a: 'Always. The summary sits beside the transcript and the recording it came from, so you can read or hear the exact words.',
  },
  {
    q: 'Does the receptionist pretend to be a person?',
    a: 'No. It says that it is an automated assistant, then asks who is calling, why, and when to call back. It speaks English and does not book meetings or pass calls on.',
  },
] as const;

export default function AiFeaturesPage() {
  return (
    <Site>
      <Top
        trail={[{ name: 'Features', path: '/features' }, { name: 'AI', path: '/features/ai' }]}
        title="Nobody took this job to type up calls"
        lede="So GrowthDialer writes up the calls you made and answers the ones you missed. The talking stays with you."
        visual={<CallRecord />}
      />
      <Band title="Before, during and after a call">
        <Points items={[
          { title: 'Before', body: 'The summary of your last call is on the lead, next to your notes and your script. No digging through old recordings.' },
          { title: 'During', body: 'When you call several people at once, voicemail greetings are recognised and skipped. You only hear people.' },
          { title: 'After', body: 'A transcript, a short summary and the next step are written on the lead. You go straight to the next call.' },
        ]} />
      </Band>
      <Band tone="soft">
        <Feature
          title="A receptionist for the calls you miss"
          body="People call back while you are on another call. The AI Receptionist picks up, says what it is, asks the right three questions and leaves the message in your Inbox."
          plan={`Growth, ${LIMITS.growth.receptionistMinutes} minutes a month. Pro, ${LIMITS.pro.receptionistMinutes} minutes a month.`}
          visual={<MissedCall />}
        />
      </Band>
      <Band title="What it will not do">
        <Points items={[
          { title: 'Hide its source', body: 'Every summary has the transcript and the recording beside it. If it got something wrong, you can see that.' },
          { title: 'Make up numbers', body: 'It writes what was said on the call. It does not guess at deal sizes or forecasts.' },
          { title: 'Call people for you', body: 'Your prospects talk to you. AI that places calls is on the roadmap, and we will say so clearly when it exists.' },
        ]} />
      </Band>
      <Questions title="Questions about the AI" items={FAQS} />
      <EndBand title="Make a call and read what it wrote." second={{ label: 'See all features', href: '/features' }} />
    </Site>
  );
}
