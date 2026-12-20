import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BrainCircuit, Plug2, Users } from 'lucide-react';
import { Navbar, Footer } from '@/components/marketing/v2/Chrome';
import {
  Faq,
  HowItWorks,
  PricingTeaser,
  SectionHead,
  StackBand,
} from '@/components/marketing/v2/Sections';
import { Reveal } from '@/components/ui/reveal';
import { MARKETING_SITE } from '@/lib/marketing/navigation';
import {
  ChapterNav,
  CoachingStrip,
  DeliverabilityRail,
  DialingBento,
  FeaturePageCta,
  FloorplanHero,
  IntelligenceBand,
  VoiceAgentRoadmap,
} from '@/components/marketing/pages/features-floorplan';
import { withShareMeta } from "@/lib/marketing/share-metadata";

export const metadata: Metadata = withShareMeta({
  title: 'Features — Power Dialer & Conversation Intelligence',
  description:
    'Everything GrowthDialer does today: power and parallel dialing, AI call briefs, conversation intelligence, live coaching floor, and number-health monitoring.',
  alternates: { canonical: `${MARKETING_SITE}/features` },
  openGraph: {
    title: 'GrowthDialer Features',
    description: 'Dialing, intelligence, coaching, and deliverability — one calling layer for your team.',
    url: `${MARKETING_SITE}/features`,
  },
});

const SUBPAGES = [
  {
    icon: BrainCircuit,
    title: 'AI platform',
    body: 'Stop writing call notes: transcripts, summaries, and sentiment on recorded calls, plus live coaching for managers. The AI voice agent is on the roadmap.',
    href: '/features/ai',
  },
  {
    icon: Users,
    title: 'Salesfloor',
    body: 'Coach while the call is happening: live monitoring, whisper and barge on Pro, and leaderboards and coaching dashboards on Growth.',
    href: '/features/salesfloor',
  },
  {
    icon: Plug2,
    title: 'Integrations',
    body: 'Keep your CRM current without typing: HubSpot call logging is live. More CRM connectors are in development — join the waitlist and we’ll tell you when yours ships.',
    href: '/integrations',
  },
];

const FEATURES_FAQS = [
  {
    q: 'Is everything on this page live today?',
    a: 'Almost. Dialing, recordings, transcripts, AI briefs, analytics, live coaching (listen, whisper, barge), and HubSpot call logging are live. Some are plan-specific: AI post-call summaries and call scoring are on Growth and Pro, live coaching is on Pro. Other CRM connectors are in development and waitlist-only, and we label each one on the site.',
  },
  {
    q: 'How does the AI work — is it a black box?',
    a: 'No. The AI call brief shows you the transcript it was written from. Summaries, sentiment, and next steps are generated per recorded call, and every brief links back to the recording it came from.',
  },
  {
    q: 'Do I need a phone system to use GrowthDialer?',
    a: 'No. Calls run in your browser, so a computer and a headset are enough. You buy local numbers in-app and can run a spam-risk check on each one.',
  },
  {
    q: 'What about compliance?',
    a: 'We give you controls and records, not a certificate. Leads flagged Do Not Call are removed from every dialing queue, the dialer can skip leads outside their local calling hours, and every call, recording, and disposition is logged on the lead timeline as an audit trail. You stay responsible for your own consent and calling rules.',
  },
] as const;

export default function FeaturesPage() {
  return (
    <div className="theme-marketing min-h-screen bg-white text-zinc-950 antialiased">
      <Navbar />
      <main>
        <FloorplanHero />
        <ChapterNav />
        <DialingBento />
        <IntelligenceBand />
        <DeliverabilityRail />
        <CoachingStrip />
        <VoiceAgentRoadmap />

        <div className="pm-section-tight pm-divider bg-zinc-50/60">
          <div className="pm-container">
            <SectionHead eyebrow="Go deeper" title="Explore each surface." />
            <div className="grid gap-4 md:grid-cols-3">
              {SUBPAGES.map((s, i) => (
                <Reveal key={s.title} delay={i * 80}>
                  <Link href={s.href} className="pm-card pm-card-hover group flex h-full flex-col p-7">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#6d28d9]/10 text-[#6d28d9]">
                      <s.icon className="h-5 w-5" />
                    </span>
                    <h3 className="pm-h-card mt-5">{s.title}</h3>
                    <p className="pm-body mt-3 flex-1 !text-[14.5px]">{s.body}</p>
                    <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-950">
                      Learn more <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </span>
                  </Link>
                </Reveal>
              ))}
            </div>
          </div>
        </div>

        <StackBand />
        <HowItWorks />
        <PricingTeaser />
        <div className="pm-divider">
          <Faq items={FEATURES_FAQS} eyebrow="FAQ" title="Straight answers." />
        </div>
        <FeaturePageCta
          eyebrow="Get started"
          title="Walk the whole floor. Free for 7 days."
          lede="Try dialing, transcripts, coaching, and number health on your own calls — in your browser. No credit card, no phone system."
          secondary={{ label: 'See pricing', href: '/pricing' }}
        />
      </main>
      <Footer />
    </div>
  );
}
