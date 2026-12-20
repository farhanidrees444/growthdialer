import type { Metadata } from 'next';
import { Navbar, Footer } from '@/components/marketing/v2/Chrome';
import { Faq, PricingTeaser } from '@/components/marketing/v2/Sections';
import { MARKETING_SITE } from '@/lib/marketing/navigation';
import { FeaturePageCta } from '@/components/marketing/pages/features-floorplan';
import { CoachingDepth, FloorBoard, FloorDay, SalesfloorHero } from '@/components/marketing/pages/features-salesfloor';
import { withShareMeta } from "@/lib/marketing/share-metadata";

export const metadata: Metadata = withShareMeta({
  title: 'Salesfloor — Live Coaching & Team Visibility',
  description:
    'The GrowthDialer salesfloor: listen to live calls, whisper or barge in, take over, leave post-call feedback, and review team performance from real call data.',
  alternates: { canonical: `${MARKETING_SITE}/features/salesfloor` },
  openGraph: {
    title: 'GrowthDialer Salesfloor',
    description: 'Live call monitoring, coaching feedback, and team analytics for sales managers.',
    url: `${MARKETING_SITE}/features/salesfloor`,
  },
});

const SALESFLOOR_FAQS = [
  {
    q: 'Can managers really listen live?',
    a: 'Yes, on Pro. Managers open the salesfloor, see who’s on a call, and listen in with one click. After the call, feedback can point to the transcript, so coaching lands on specifics.',
  },
  {
    q: 'Can I coach a rep during the call?',
    a: 'Yes. Whisper lets you talk to the rep without the prospect hearing, barge adds you to the conversation, and takeover hands the call to you. All of it runs in the browser on the Pro plan.',
  },
  {
    q: 'Does the salesfloor work for remote teams?',
    a: 'Yes. It’s all in the browser — no office, no desk phones. Managers coach from anywhere, and reps dial from anywhere.',
  },
] as const;

export default function SalesfloorPage() {
  return (
    <div className="theme-marketing min-h-screen bg-white text-zinc-950 antialiased">
      <Navbar />
      <main>
        <SalesfloorHero />
        <FloorBoard />
        <FloorDay />
        <CoachingDepth />
        <PricingTeaser />
        <div className="pm-divider">
          <Faq items={SALESFLOOR_FAQS} eyebrow="FAQ" title="Salesfloor, answered." />
        </div>
        <FeaturePageCta
          eyebrow="The manager’s view"
          title="Step onto the floor."
          lede="Listen live, coach from the transcript, and see the whole team in one glance — free for 7 days, no credit card."
          secondary={{ label: 'See pricing', href: '/pricing' }}
        />
      </main>
      <Footer />
    </div>
  );
}
