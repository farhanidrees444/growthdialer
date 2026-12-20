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
  TranscriptStream,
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
import { withShareMeta } from "@/lib/marketing/share-metadata";

export const metadata: Metadata = withShareMeta({
  title: { absolute: 'GrowthDialer — The AI Dialer for Teams That Close on Calls' },
  description:
    `Power and parallel dialing, automatic transcripts, and AI-written call briefs. The voice-first sales dialer for outbound teams. From ${STARTING_PRICE.monthly}/seat/mo, or ${STARTING_PRICE.annual} billed annually. ${TRIAL_DAYS}-day free trial, no credit card.`,
  alternates: { canonical: 'https://growthdialer.com' },
});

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
    body: 'Get through a cold list without waiting on every ring. Parallel dialing calls up to five prospects at once on every plan and puts you through to the one who answers.',
    bullets: [
      'Spend less time on voicemail greetings — answering machines are detected on each line',
      'Leave a message without saying it again — drop a pre-recorded voicemail in one click',
      'Talk to the person who picked up — the answered call is routed straight to you',
    ],
    visual: (
      <BrowserFrame url="app.growthdialer.com/dialer/parallel" badge={<LiveBadge label="5 lines · live" />}>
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
      'Go back to what was said — calls can be recorded automatically',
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
    eyebrow: 'AI call briefs',
    title: 'The notes are written when you hang up.',
    body: 'Stop typing up calls. Recorded calls are transcribed on every plan, and on Growth and Pro the AI writes a short summary — key points, objections, next steps — onto the lead.',
    bullets: [
      'Remember what was promised — follow-ups and objections pulled from the transcript',
      'See how a call went at a glance — sentiment and keywords on recorded calls',
      'Keep HubSpot current — the call and its outcome are logged when you disposition',
    ],
    visual: (
      <BrowserFrame url="app.growthdialer.com/calls/rec_8f3k2" badge={<LiveBadge label="Brief ready · 8s after hang-up" />}>
        <AiBrief />
      </BrowserFrame>
    ),
  },
  {
    eyebrow: 'Conversation analytics',
    title: 'See what “great” sounds like.',
    body: 'Find out what your best reps do differently. Connect rate, talk time, sentiment, and topics are tracked per rep, so coaching starts from the numbers instead of a hunch.',
    bullets: [
      'See where each rep stands — talk time, sentiment, and keyword trends per rep',
      'Review more calls in less time — AI call scoring on Growth and Pro',
      'Give the team a scoreboard — leaderboard on Growth and Pro',
    ],
    visual: (
      <BrowserFrame url="app.growthdialer.com/analytics" caption={null}>
        <AnalyticsSnap />
      </BrowserFrame>
    ),
    flip: true,
  },
  {
    eyebrow: 'Live coaching',
    title: 'Coach the call, not the recording.',
    body: 'Help a rep while the prospect is still on the line. On Pro, managers listen to live calls, whisper advice only the rep hears, or join the call when it needs saving.',
    bullets: [
      'Hear calls as they happen — listen in from the salesfloor',
      'Save a call that’s slipping — barge in or take over without dropping the prospect',
      'Make feedback specific — tie it to what was said in the transcript',
    ],
    visual: (
      <BrowserFrame url="app.growthdialer.com/salesfloor" badge={<LiveBadge label="Manager listening · live" />}>
        <TranscriptStream />
      </BrowserFrame>
    ),
  },
];

const NUMBER_ROWS: FeatureRow[] = [
  {
    eyebrow: 'Number health',
    title: 'Find out before your number gets flagged.',
    body: 'Keep your calls from showing up as spam. Run a deliverability check on any number you own, watch its connect rate as you dial, and swap it out before it costs you pickups.',
    bullets: [
      'See how carriers label you — spam-risk check on each number',
      'Catch problems early — connect rate tracked per number as volume grows',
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
      'Find any conversation — recordings and transcripts kept on the lead',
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
          lede="Stop writing call notes. Recorded calls are transcribed on every plan; AI summaries and call scoring come with Growth and Pro."
          rows={INTEL_ROWS}
        />
        <IntentRoadmap />
        <AiAgents />
        <Omnichannel />
        <StackBand />
        <PersonaCards />
        <DeliverabilityBand
          eyebrow="Deliverability"
          title="Numbers that stay out of spam."
          lede="Prospects only answer calls that don't look like spam. Check each number's health and act before your connect rate drops."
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
          lede="Start your 7-day trial: dial up to five lines at once, and get a recording and transcript of each recorded call. No credit card, no sales call required."
        />
      </main>
      <Footer />
    </div>
  );
}
