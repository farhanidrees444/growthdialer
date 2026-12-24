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
  DeliverabilityRail,
  DialingBento,
  FeaturePageCta,
  FloorplanHero,
  IntelligenceBand,
  ReceptionistStrip,
  VoiceAgentRoadmap,
} from '@/components/marketing/pages/features-floorplan';
import { withShareMeta } from "@/lib/marketing/share-metadata";

export const metadata: Metadata = withShareMeta({
  title: 'Features — Power Dialer, Parallel Dialer & AI Receptionist',
  description:
    'Everything GrowthDialer does today: power and parallel dialing, call transcripts and AI summaries, an AI Receptionist for missed calls, reports, and number health.',
  alternates: { canonical: `${MARKETING_SITE}/features` },
  openGraph: {
    title: 'GrowthDialer Features',
    description: 'Dialing, call notes, number health, and an AI Receptionist in one place.',
    url: `${MARKETING_SITE}/features`,
  },
});

const SUBPAGES = [
  {
    icon: BrainCircuit,
    title: 'AI platform',
    body: 'Stop writing call notes. See what the AI does with a recorded call and with a call you missed, and what it will never do.',
    href: '/features/ai',
  },
  {
    icon: Users,
    title: 'Plans',
    body: 'See what each plan opens, line by line, and what it costs per seat.',
    href: '/pricing',
  },
  {
    icon: Plug2,
    title: 'Integrations',
    body: 'CRM connectors are in development, starting with HubSpot. Join the waitlist and we’ll tell you when yours ships. Until then, CSV in and out.',
    href: '/integrations',
  },
];

const FEATURES_FAQS = [
  {
    q: 'Is everything on this page live today?',
    a: 'Yes, except what is labeled roadmap or in development. Some parts belong to a plan: parallel dialing is on Pro, and transcripts, AI summaries, and the AI Receptionist are on Growth and Pro. Live coaching, AI that places calls, and CRM connectors are not live yet.',
  },
  {
    q: 'How does the AI work — is it a black box?',
    a: 'No. Each summary is written from one recorded call, and the transcript and recording sit right beside it, so you can check it.',
  },
  {
    q: 'Do I need a phone system to use GrowthDialer?',
    a: 'No. Calls run in your browser, so a computer and a headset are enough. You buy local numbers in the app and can call the same day.',
  },
  {
    q: 'What about compliance?',
    a: 'We give you controls and records, not a certificate. Leads flagged Do Not Call are removed from every dialing queue, calls outside 8 AM to 9 PM on the lead’s own clock are stopped, and every call and outcome is kept on the lead’s history. You stay responsible for your own consent and calling rules.',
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
        <ReceptionistStrip />
        <VoiceAgentRoadmap />

        <div className="pm-section-tight pm-divider bg-zinc-50/60">
          <div className="pm-container">
            <SectionHead eyebrow="Go deeper" title="Explore each surface." />
            <div className="grid gap-4 md:grid-cols-3">
              {SUBPAGES.map((s, i) => (
                <Reveal key={s.title} delay={i * 80}>
                  <Link href={s.href} className="pm-card pm-card-hover group flex h-full flex-col p-7">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#5a49e6]/10 text-[#5a49e6]">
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
          title="Try it on your own list. Free for 7 days."
          lede="Power and parallel dialing, transcripts, and number health on your own calls, in your browser. No credit card, no phone system."
          secondary={{ label: 'See pricing', href: '/pricing' }}
        />
      </main>
      <Footer />
    </div>
  );
}
