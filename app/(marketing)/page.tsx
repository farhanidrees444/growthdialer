import type { Metadata } from 'next';
import { Navbar, Footer } from '@/components/marketing/v2/Chrome';
import { Hero } from '@/components/marketing/v2/Hero';
import {
  CapabilityMarquee,
  DarkIntelligence,
  DeliverabilityBand,
  Faq,
  FinalCta,
  HowItWorks,
  ModesBento,
  PersonaCards,
  PositioningStrip,
  PricingTeaser,
  ProofBand,
  StackBand,
  type FeatureRow,
} from '@/components/marketing/v2/Sections';
import {
  AiBrief,
  AnalyticsSnap,
  BrowserFrame,
  ClickToCall,
  ComplianceCard,
  LiveBadge,
  NumberHealth,
  ParallelDial,
  PowerQueue,
  ReceptionistTalk,
} from '@/components/marketing/v2/Mockups';
import {
  AiAgents,
  IntentRoadmap,
  LiveRoadmap,
  Omnichannel,
  ProblemSolution,
  TrustStrip,
  WhyGrowthDialer,
} from '@/components/marketing/v2/HomeNew';
import { FAQS, POSITIONING } from '@/components/marketing/v2/copy';
import { JsonLd } from '@/components/marketing/v2/JsonLd';
import { STARTING_PRICE, TRIAL_DAYS } from '@/lib/marketing/plan-pricing';

export const metadata: Metadata = {
  title: { absolute: 'GrowthDialer — The AI Dialer for Teams That Close on Calls' },
  description:
    `Power and parallel dialing, call transcripts, AI-written summaries, and a receptionist for missed calls. The voice-first sales dialer for outbound teams. From ${STARTING_PRICE.monthly}/seat/mo, or ${STARTING_PRICE.annual} billed annually. ${TRIAL_DAYS}-day free trial, no credit card.`,
  alternates: { canonical: 'https://growthdialer.com' },
};

const FAQ_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQS.map((f) => ({
    '@type': 'Question',
    name: f.q,
    acceptedAnswer: { '@type': 'Answer', text: f.a },
  })),
};

const DIALING_ROWS: FeatureRow[] = [
  {
    eyebrow: 'Power dialer',
    title: 'Back-to-back calls. No dead air.',
    body: 'Spend the hour talking, not dialing. The next number loads the moment you pick an outcome, so notes and follow-ups happen between calls instead of after hours.',
    bullets: [
      'Keep your rhythm — one click saves the outcome and moves on',
      'Skip the data entry — each call is logged to the lead automatically',
      'Look local — calls go out from your number closest to the lead’s area code',
    ],
    visual: (
      <BrowserFrame url="app.growthdialer.com/dialer" badge={<LiveBadge label="Power session · live" />}>
        <PowerQueue />
      </BrowserFrame>
    ),
  },
  {
    eyebrow: 'Parallel dialer',
    title: 'Five lines. One conversation.',
    body: 'Get through a cold list without waiting on every ring. On Pro, parallel dialing calls up to five prospects at once and puts you through to the one who answers.',
    bullets: [
      'Spend less time on voicemail greetings — answering machines are detected on each line',
      'Leave a message without saying it again — drop your recorded voicemail with one key',
      'Talk to the person who picked up — the answered call is routed straight to you',
    ],
    visual: (
      <BrowserFrame url="app.growthdialer.com/dialer" badge={<LiveBadge label="5 lines · live" />}>
        <ParallelDial />
      </BrowserFrame>
    ),
    flip: true,
  },
  {
    eyebrow: 'Click-to-call',
    title: 'Your browser is the phone.',
    body: 'Start calling without a desk phone or a softphone to install. Click a number in your lead list and the call runs in the browser tab you already have open.',
    bullets: [
      'Nothing to install — calls run in your browser with a headset',
      'Go back to what was said — turn recording on once and it stays on',
      'Get a local number the same day — buy it inside the app',
    ],
    visual: (
      <BrowserFrame url="app.growthdialer.com/leads" caption={null}>
        <ClickToCall />
      </BrowserFrame>
    ),
  },
];

const INTEL_ROWS: FeatureRow[] = [
  {
    eyebrow: 'AI call summaries',
    title: 'The notes are written when you hang up.',
    body: 'Stop typing up calls. On Growth and Pro, each recorded call gets a transcript and a short AI summary with the next step, saved on the lead.',
    bullets: [
      'Remember what was promised — the next step is written down for you',
      'Check it yourself — the recording and transcript sit beside the summary',
      'Find any call later — search what was said, by lead or by word',
    ],
    visual: (
      <BrowserFrame url="app.growthdialer.com/calls/rec_8f3k2" badge={<LiveBadge label="Summary ready" />}>
        <AiBrief />
      </BrowserFrame>
    ),
  },
  {
    eyebrow: 'Reports',
    title: 'See what “great” sounds like.',
    body: 'Find out what your best reps do differently. Calls, pickups, and talk time are counted for each person, so coaching starts from the numbers instead of a hunch.',
    bullets: [
      'See where each rep stands — calls, pickups, and talk time side by side',
      'Call when people answer — your best hours, from your own calls',
      'Know when to stop — how many tries it takes until someone picks up',
    ],
    visual: (
      <BrowserFrame url="app.growthdialer.com/reports" caption={null}>
        <AnalyticsSnap />
      </BrowserFrame>
    ),
    flip: true,
  },
  {
    eyebrow: 'AI Receptionist',
    title: 'Missed calls get answered.',
    body: 'When nobody can pick up, an automated assistant answers, says what it is, and asks for the caller’s name, why they called, and when to call back. In English, on paid Growth and Pro plans.',
    bullets: [
      'Read it instead of replaying it — the message lands in your Inbox as text',
      'Know right away — you get an email when a message comes in',
      'Stay in control — it only uses facts you wrote, and never quotes prices',
    ],
    visual: (
      <BrowserFrame url="app.growthdialer.com/receptionist" badge={<LiveBadge label="Taking a message" />}>
        <ReceptionistTalk />
      </BrowserFrame>
    ),
  },
];

const NUMBER_ROWS: FeatureRow[] = [
  {
    eyebrow: 'Number health',
    title: 'See which number people stopped answering.',
    body: 'A number that calls too much stops getting answered. GrowthDialer watches how often people pick up on each number you own and tells you when to rest one.',
    bullets: [
      'Never overuse a number — each one stops at 100 calls a day',
      'Catch problems early — pickups counted per number as volume grows',
      'Know when to act — a clear status and next step for every number',
    ],
    visual: (
      <BrowserFrame url="app.growthdialer.com/numbers" caption={null}>
        <NumberHealth />
      </BrowserFrame>
    ),
  },
  {
    eyebrow: 'Records & audit',
    title: 'Every call, on the record.',
    body: 'Answer a compliance question without digging through spreadsheets. Calls, recordings, outcomes, and Do Not Call flags are logged to the lead as you work.',
    bullets: [
      'Never call a DNC lead by mistake — the flag removes them from every queue',
      'Find any conversation — recordings kept on the lead, transcripts on Growth and Pro',
      'See the whole history — every outcome on the lead’s timeline',
    ],
    visual: (
      <BrowserFrame url="app.growthdialer.com/leads/rec_8f3k2" caption={null}>
        <ComplianceCard />
      </BrowserFrame>
    ),
    flip: true,
  },
];

export default function LandingPage() {
  return (
    <div className="theme-marketing min-h-screen bg-white text-zinc-950 antialiased">
      <Navbar />
      <main>
        <JsonLd data={FAQ_JSON_LD} />
        <Hero />
        <ProofBand />
        <CapabilityMarquee />
        <TrustStrip />
        <ProblemSolution />
        <PositioningStrip line={POSITIONING.line} />
        <ModesBento
          eyebrow="Dialing"
          title="Dial at the speed of your list."
          lede="Pick the speed that fits the list: one number at a time, back-to-back, or up to five at once. The workflow stays the same."
          rows={DIALING_ROWS}
        />
        <DarkIntelligence
          eyebrow="Intelligence"
          title="The call writes its own notes."
          lede="Stop writing call notes. On Growth and Pro, recorded calls come back as a transcript and a short summary, and missed calls come back as a message."
          rows={INTEL_ROWS}
        />
        <IntentRoadmap />
        <AiAgents />
        <Omnichannel />
        <StackBand />
        <PersonaCards />
        <DeliverabilityBand
          eyebrow="Deliverability"
          title="Look after the numbers you call from."
          lede="People answer numbers that aren't worn out. See how each one is doing and act before fewer people pick up."
          rows={NUMBER_ROWS}
        />
        <HowItWorks />
        <WhyGrowthDialer />
        <LiveRoadmap />
        <PricingTeaser />
        <div className="pm-divider">
          <Faq title="Fair questions. Straight answers." />
        </div>
        <FinalCta
          title="Put your list on five lines."
          lede="Start your 7-day trial: dial up to five lines at once, and get a transcript of each call you record. No credit card, no sales call needed."
        />
      </main>
      <Footer />
    </div>
  );
}
