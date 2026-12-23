import type { Metadata } from 'next';
import type { PseoCompetitor } from './pseo-competitors';
import { GROWTHDIALER_PRICE, GROWTHDIALER_PRICE_ANNUAL } from './pseo-competitors';
import { MARKETING_SITE } from './navigation';

export function buildVsPageMetadata(competitor: PseoCompetitor): Metadata {
  const title = `${competitor.name} Alternative — GrowthDialer AI Sales Dialer`;
  const description = `Looking for a ${competitor.name} alternative? Meet GrowthDialer — the AI-native power dialer with conversation intelligence, call recording, and per-seat pricing from ${GROWTHDIALER_PRICE}/seat/mo (${GROWTHDIALER_PRICE_ANNUAL} billed annually). 7-day free trial, no credit card.`;
  const url = `${MARKETING_SITE}/vs/${competitor.slug}`;

  return {
    title,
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
  };
}

export function buildVsHeroTitle(competitor: PseoCompetitor): string {
  return `${competitor.name} dials. GrowthDialer understands every call.`;
}

export function buildVsHeroSubtitle(competitor: PseoCompetitor): string {
  return `${competitor.positioning} GrowthDialer adds AI transcription and sentiment on every plan, AI summaries on Growth and Pro, and a live coaching floor on Pro — with per-seat pricing from ${GROWTHDIALER_PRICE}/seat/mo (${GROWTHDIALER_PRICE_ANNUAL}/seat/mo billed annually) and a 7-day free trial, no credit card.`;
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
      description: `${competitor.name} is known for ${competitor.knownFor}. GrowthDialer ships transcripts, sentiment, and a searchable recording library on every plan, and AI summaries on Growth and Pro — no separate conversation-intelligence SKU.`,
    },
    {
      title: 'Transparent per-seat pricing',
      description: `${priceNote} GrowthDialer starts at ${GROWTHDIALER_PRICE}/seat/mo, or ${GROWTHDIALER_PRICE_ANNUAL}/seat/mo billed annually — AI briefs, recording, and transcription included. Sequences are in beta; HubSpot is the live CRM connector and others are in development, labeled on the site.`,
    },
    {
      title: 'Start with a trial, not a contract',
      description: `Run a 7-day free trial — no credit card — and judge call quality and AI briefs on your own calls. Monthly billing, no annual lock-in.`,
    },
    {
      title: 'Built for managers who review async',
      description: `Disposition tracking and AI insights let managers coach from recordings, and on Pro they can listen, whisper, or barge into live calls.`,
    },
  ];
}

export function buildVsFaqs(competitor: PseoCompetitor) {
  return [
    {
      question: `Is GrowthDialer a good ${competitor.name} alternative?`,
      answer: `Yes — if you need conversation intelligence, AI call summaries (Growth and Pro), and per-seat pricing alongside power or parallel dialing. ${competitor.name} excels at ${competitor.knownFor}; GrowthDialer adds intelligence on every recorded conversation.`,
    },
    {
      question: `How does GrowthDialer pricing compare to ${competitor.name}?`,
      answer: `GrowthDialer starts at ${GROWTHDIALER_PRICE}/seat/mo (or ${GROWTHDIALER_PRICE_ANNUAL}/seat/mo billed annually) with a 7-day free trial and no credit card. ${competitor.name} public pricing starts around ${competitor.priceFrom} (${competitor.priceModel.replace('-', ' ')}). Compare total cost at your team size before switching.`,
    },
    {
      question: `Can I migrate from ${competitor.name} to GrowthDialer?`,
      answer: `Import leads via CSV, export call history the same way, and run a phased rollout alongside your current stack. HubSpot is the live CRM connector today; others are in development.`,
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
