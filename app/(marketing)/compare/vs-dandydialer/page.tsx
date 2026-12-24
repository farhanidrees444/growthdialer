import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CompareVsTemplate } from '@/components/marketing/v2/CompareVs';
import { getCompetitorBySlug } from '@/lib/marketing/pseo-competitors';
import { MARKETING_SITE } from '@/lib/marketing/navigation';

const SLUG = 'dandydialer';

export const metadata: Metadata = {
  title: { absolute: 'GrowthDialer vs DandyDialer — AI Dialer Comparison' },
  description:
    'Compare GrowthDialer vs DandyDialer: power and parallel dialing, AI call summaries, AI Receptionist, and per-seat pricing. 7-day free trial, no credit card.',
  alternates: { canonical: `${MARKETING_SITE}/compare/vs-dandydialer` },
  openGraph: {
    title: 'GrowthDialer vs DandyDialer',
    description: 'Outbound AI dialer comparison for B2B sales teams.',
    url: `${MARKETING_SITE}/compare/vs-dandydialer`,
  },
};

export default function VsDandyDialerPage() {
  const competitor = getCompetitorBySlug(SLUG);
  if (!competitor) notFound();
  return <CompareVsTemplate competitor={competitor} basePath="compare" />;
}
