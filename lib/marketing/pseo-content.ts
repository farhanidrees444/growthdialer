import type { Metadata } from 'next';
import { FACTS_CHECKED, OUR_FACTS, comparePath, type PseoCompetitor } from './pseo-competitors';
import { MARKETING_SITE } from './navigation';
import { STARTING_PRICE, TRIAL_DAYS } from './plan-pricing';
import { withShareMeta } from './share-metadata';

export function buildVsPageMetadata(competitor: PseoCompetitor): Metadata {
  const url = `${MARKETING_SITE}${comparePath(competitor.slug)}`;
  const description = `GrowthDialer and ${competitor.name} side by side: price, trial, dialing and what each one lacks, read from their own pricing page on ${FACTS_CHECKED}.`;

  return withShareMeta({
    // Absolute: the name already carries the brand, so the site's "| GrowthDialer" suffix would repeat it.
    title: { absolute: `GrowthDialer vs ${competitor.name}: price and features` },
    description,
    alternates: { canonical: url },
    openGraph: { title: `GrowthDialer vs ${competitor.name}`, description, url, type: 'website' },
    robots: { index: true, follow: true },
  });
}

export function buildVsFaqs(competitor: PseoCompetitor) {
  const { name, facts } = competitor;
  return [
    {
      q: `Is GrowthDialer a good alternative to ${name}?`,
      a: `It is if ${competitor.ours} ${name} is the better choice if ${competitor.better}`,
    },
    {
      q: `How much does ${name} cost next to GrowthDialer?`,
      a: `On ${FACTS_CHECKED} the ${name} pricing page said: ${facts.price ?? 'no price'}. GrowthDialer starts at ${OUR_FACTS.price}, for each seat. Compare the plans that have the features you need, not only the lowest price.`,
    },
    {
      q: `How do I move from ${name}?`,
      a: `Get your leads out of ${name} as a CSV file, if it lets you, or use the list you started from, and upload it here. Names, companies and numbers are matched for you. Run both side by side during the ${TRIAL_DAYS}-day trial before you cancel anything. Phone numbers cannot be moved to GrowthDialer yet, so you call from a new one.`,
    },
    {
      q: 'What does GrowthDialer not have yet?',
      a: 'Direct CRM connections, listening in on live calls, call sequences and a public API. If you need one of those today, choose a tool that has it.',
    },
  ];
}

export function buildVsJsonLd(competitor: PseoCompetitor) {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: `GrowthDialer vs ${competitor.name}`,
      description: `GrowthDialer from ${STARTING_PRICE.monthly} a seat each month, next to ${competitor.name}.`,
      url: `${MARKETING_SITE}${comparePath(competitor.slug)}`,
      isPartOf: { '@type': 'WebSite', name: 'GrowthDialer', url: MARKETING_SITE },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: buildVsFaqs(competitor).map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a },
      })),
    },
  ];
}
