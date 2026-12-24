import type { Metadata } from 'next';
import { Navbar, Footer } from '@/components/marketing/v2/Chrome';
import { Faq, PricingTeaser } from '@/components/marketing/v2/Sections';
import { MARKETING_SITE } from '@/lib/marketing/navigation';
import { BreadcrumbJsonLd } from '@/components/marketing/v2/BreadcrumbJsonLd';
import { FeaturePageCta } from '@/components/marketing/pages/features-floorplan';
import { AiHero, AiStages, AiHonesty, AiRoadmap } from '@/components/marketing/pages/features-ai';
import { withShareMeta } from "@/lib/marketing/share-metadata";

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

const AI_FAQS = [
  {
    q: 'Can the AI answer or place calls?',
    a: 'It answers. The AI Receptionist picks up calls you miss, asks who is calling, why, and when to call back, and puts the message in your Inbox. It works in English and is part of paid Growth and Pro plans. AI that places calls on its own is on the roadmap, not live.',
  },
  {
    q: 'Which AI features are live today?',
    a: 'Transcripts and summaries of recorded calls, voicemail detection in the parallel dialer, and the AI Receptionist. Transcripts, summaries, and the Receptionist are on Growth and Pro. The parallel dialer is on Pro.',
  },
  {
    q: 'Do I have to trust the AI blindly?',
    a: 'No. Every summary sits next to the transcript and recording it was written from, so reps can read the short version and managers can always verify against the source.',
  },
  {
    q: 'Does AI work on unrecorded calls?',
    a: 'No. Transcripts and summaries need a recording to work from. You turn recording on in Settings, and calls over 30 seconds are kept.',
  },
] as const;

export default function AiFeaturesPage() {
  return (
    <div className="theme-marketing min-h-screen bg-white text-zinc-950 antialiased">
      <Navbar />
      <BreadcrumbJsonLd
        crumbs={[
          { name: 'Features', path: '/features' },
          { name: 'AI', path: '/features/ai' },
        ]}
      />
      <main>
        <AiHero />
        <AiStages />
        <AiHonesty />
        <AiRoadmap />
        <PricingTeaser />
        <div className="pm-divider">
          <Faq items={AI_FAQS} eyebrow="AI FAQ" title="Honest answers about the AI." />
        </div>
        <FeaturePageCta
          eyebrow="Get started"
          title="Let the notes write themselves."
          lede="Start with the dialer, free for 7 days, no credit card. Transcripts and summaries come with Growth and Pro."
          secondary={{ label: 'See all features', href: '/features' }}
        />
      </main>
      <Footer />
    </div>
  );
}
