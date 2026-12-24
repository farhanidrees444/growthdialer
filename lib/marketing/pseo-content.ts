import type { Metadata } from 'next';
import type { PseoCompetitor } from './pseo-competitors';
import { GROWTHDIALER_PRICE, GROWTHDIALER_PRICE_ANNUAL } from './pseo-competitors';
import { MARKETING_SITE } from './navigation';
import { withShareMeta } from './share-metadata';

export function buildVsPageMetadata(competitor: PseoCompetitor): Metadata {
  const title = `${competitor.name} Alternative — GrowthDialer AI Sales Dialer`;
  const description = `Looking for a ${competitor.name} alternative? Meet GrowthDialer — a power and parallel dialer with call recording, AI summaries, and per-seat pricing from ${GROWTHDIALER_PRICE}/seat/mo (${GROWTHDIALER_PRICE_ANNUAL} billed annually). 7-day free trial, no credit card.`;
  const url = `${MARKETING_SITE}/vs/${competitor.slug}`;

  return withShareMeta({
    // Absolute: the name already carries the brand, so the site's "| GrowthDialer" suffix would repeat it.
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: {
      title: `GrowthDialer vs ${competitor.name}`,
      description: `Compare GrowthDialer and ${competitor.name} — AI summaries, power dialing, and transparent per-seat pricing.`,
      url,
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
    robots: { index: true, follow: true },
  });
}

export function buildVsHeroTitle(competitor: PseoCompetitor): string {
  return `${competitor.name} dials. GrowthDialer understands every call.`;
}

export function buildVsHeroSubtitle(competitor: PseoCompetitor): string {
  return `${competitor.positioning} GrowthDialer brings power and parallel dialing, AI summaries, and an AI Receptionist into one place, with per-seat pricing from ${GROWTHDIALER_PRICE}/seat/mo (${GROWTHDIALER_PRICE_ANNUAL}/seat/mo billed annually) and a 7-day free trial, no credit card.`;
}

export function buildValueProps(competitor: PseoCompetitor) {
  const priceNote =
    competitor.priceModel === 'per-seat'
      ? `${competitor.name} bills per seat — costs compound as you hire.`
      : competitor.priceModel === 'custom'
        ? `${competitor.name} typically requires custom enterprise quotes.`
        : `${competitor.name} uses workspace-style pricing — compare total cost at your team size.`;

  return [
    {
      title: 'Intelligence included, not bolted on',
      description: `${competitor.name} is known for ${competitor.knownFor}. GrowthDialer includes transcripts and AI summaries on Growth and Pro, and recordings on every plan.`,
    },
    {
      title: 'Transparent per-seat pricing',
      description: `${priceNote} GrowthDialer starts at ${GROWTHDIALER_PRICE}/seat/mo, or ${GROWTHDIALER_PRICE_ANNUAL}/seat/mo billed annually — power dialing and recording included. Transcripts, summaries, and the AI Receptionist come with Growth; parallel dialing comes with Pro. CRM connectors are in development.`,
    },
    {
      title: 'Start with a trial, not a contract',
      description: `Run a 7-day free trial — no credit card — and judge the power dialer and call quality on your own calls. Monthly billing, no annual lock-in.`,
    },
    {
      title: 'Built for managers who review async',
      description: `Reports per rep, recordings, and AI summaries on Growth and Pro let managers coach from what was said.`,
    },
  ];
}

export function buildVsFaqs(competitor: PseoCompetitor) {
  return [
    {
      question: `Is GrowthDialer a good ${competitor.name} alternative?`,
      answer: `Yes, if you want power or parallel dialing, AI call summaries, and a published per-seat price. ${competitor.name} is known for ${competitor.knownFor}. If you need a CRM connection or live call coaching today, GrowthDialer does not have those yet.`,
    },
    {
      question: `How does GrowthDialer pricing compare to ${competitor.name}?`,
      answer: `GrowthDialer starts at ${GROWTHDIALER_PRICE}/seat/mo (or ${GROWTHDIALER_PRICE_ANNUAL}/seat/mo billed annually) with a 7-day free trial and no credit card. ${competitor.name} public pricing starts around ${competitor.priceFrom} (${competitor.priceModel.replace('-', ' ')}). Compare total cost at your team size before switching.`,
    },
    {
      question: `Can I migrate from ${competitor.name} to GrowthDialer?`,
      answer: `Import leads via CSV, export call history the same way, and run a phased rollout alongside your current stack. CRM connectors are in development, HubSpot first.`,
    },
  ];
}

export function buildVsJsonLd(competitor: PseoCompetitor) {
  const url = `${MARKETING_SITE}/vs/${competitor.slug}`;
  const faqs = buildVsFaqs(competitor);

  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: `GrowthDialer vs ${competitor.name}`,
      description: buildVsHeroSubtitle(competitor),
      url,
      isPartOf: { '@type': 'WebSite', name: 'GrowthDialer', url: MARKETING_SITE },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.map((f) => ({
        '@type': 'Question',
        name: f.question,
        acceptedAnswer: { '@type': 'Answer', text: f.answer },
      })),
    },
  ];
}
