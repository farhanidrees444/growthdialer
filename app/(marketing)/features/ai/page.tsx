import type { Metadata } from 'next';
import { Navbar, Footer } from '@/components/marketing/v2/Chrome';
import { Faq, PricingTeaser } from '@/components/marketing/v2/Sections';
import { MARKETING_SITE } from '@/lib/marketing/navigation';
import { FeaturePageCta } from '@/components/marketing/pages/features-floorplan';
import { AiHero, AiStages, AiHonesty, AiRoadmap } from '@/components/marketing/pages/features-ai';
import { withShareMeta } from "@/lib/marketing/share-metadata";

export const metadata: Metadata = withShareMeta({
  title: 'AI Platform — Conversation Intelligence & Coaching',
  description:
    'GrowthDialer AI: pre-call briefs, transcripts and sentiment on recorded calls, AI summaries and call scoring on Growth and Pro, live coaching (listen, whisper, barge) on Pro. The AI voice agent is on the roadmap.',
  alternates: { canonical: `${MARKETING_SITE}/features/ai` },
  openGraph: {
    title: 'GrowthDialer AI Platform',
    description: 'AI that works before, during, and after every sales call — labeled live or roadmap, honestly.',
    url: `${MARKETING_SITE}/features/ai`,
  },
});

const AI_FAQS = [
  {
    q: 'Is the AI voice agent available?',
    a: 'Not yet. The inbound AI receptionist, which would answer, qualify, and route calls, is on the roadmap and isn’t part of any plan today. What you get now is pre-call AI briefs, plus transcription and sentiment on recorded calls, with AI summaries on Growth and Pro.',
  },
  {
    q: 'Which AI features are live today?',
    a: 'AI call briefs before each dial, plus transcription, sentiment, and keyword analysis when calls are recorded. Growth and Pro add AI post-call summaries and call scoring. Managers on Pro also get live coaching: listen, whisper, barge, and takeover. AI voice agents are on the roadmap, not live.',
  },
  {
    q: 'Do I have to trust the AI blindly?',
    a: 'No. Every summary links back to the transcript and recording it was written from, so reps can read the short version and managers can always verify against the source.',
  },
  {
    q: 'Does AI work on unrecorded calls?',
    a: 'No. Transcription, summaries, and sentiment need a recording to work from. Browser calls are recorded automatically unless your recording or consent settings turn it off for that call.',
  },
] as const;

export default function AiFeaturesPage() {
  return (
    <div className="theme-marketing min-h-screen bg-white text-zinc-950 antialiased">
      <Navbar />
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
          eyebrow="The intelligence issue"
          title="Put the brief to work."
          lede="AI briefs, transcription, and sentiment — live on every recorded call, readable in 30 seconds. Free for 7 days, no credit card."
          secondary={{ label: 'Read the floor plan', href: '/features' }}
        />
      </main>
      <Footer />
    </div>
  );
}
