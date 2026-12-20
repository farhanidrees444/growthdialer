import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CompareVsTemplate } from '@/components/marketing/v2/CompareVs';
import { getCompetitorBySlug } from '@/lib/marketing/pseo-competitors';
import { MARKETING_SITE } from '@/lib/marketing/navigation';

import { withShareMeta } from "@/lib/marketing/share-metadata";
const SLUG = 'phoneburner';

export const metadata: Metadata = withShareMeta({
  title: { absolute: 'GrowthDialer vs PhoneBurner — AI Dialer Comparison' },
  description:
    'Compare GrowthDialer vs PhoneBurner: power dialing, AI call intelligence, live coaching floor, and per-seat pricing. 7-day free trial, no credit card.',
  alternates: { canonical: `${MARKETING_SITE}/compare/vs-phoneburner` },
  openGraph: {
    title: 'GrowthDialer vs PhoneBurner',
    description: 'Outbound AI dialer comparison for B2B sales teams.',
    url: `${MARKETING_SITE}/compare/vs-phoneburner`,
  },
});

export default function VsPhoneBurnerPage() {
  const competitor = getCompetitorBySlug(SLUG);
  if (!competitor) notFound();
  return <CompareVsTemplate competitor={competitor} basePath="compare" />;
}
