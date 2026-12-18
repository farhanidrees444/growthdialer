import { planPriceLine } from './plan-pricing';

/**
 * Canonical marketing copy. Feature statuses live in ./feature-status.ts and
 * prices in ./plan-pricing.ts — import those instead of inventing claims.
 */

/** Stats strip — no vanity percentages we cannot verify fleet-wide */
export const MARKETING_STATS = [
  { to: 50, suffix: '+', label: 'Countries you can dial', prefix: '' },
  { to: 3, suffix: '', label: 'AI Dialer focus modes', prefix: '' },
  { to: 8, suffix: '', label: 'Disposition outcomes built in', prefix: '' },
  { to: 4, suffix: 's', label: 'Target time to AI summary', prefix: '<' },
] as const;

/*
 * Roadmap-page lists. Statuses must agree with lib/marketing/feature-status.ts
 * (the single source of truth for Live / Beta / In development / Roadmap).
 */

/** Shipped and testable in production today */
export const LIVE_TODAY = [
  'Browser dialer: power, parallel, and click-to-call',
  'Call recording, AI transcription, and call summaries',
  'Conversation intelligence: sentiment, intent, and keywords on recorded calls',
  'AI call brief before each dial',
  'Live coaching: listen, whisper, barge, and takeover',
  'Leads import, dispositions, analytics, call logs',
  'HubSpot OAuth + call logging on disposition',
  'Team workspaces + role-based access',
  'Number health monitoring',
  'Voicemail library + drop on live calls',
] as const;

/** In the product, still limited or being hardened */
export const BETA_TODAY = [
  'Sequences (call + wait cadences)',
  'Inbound browser ringing (routing in Settings)',
] as const;

/** Waitlist connectors and reliability work being built now */
export const IN_PROGRESS = [
  'Salesforce + additional CRM connectors (waitlist)',
  'Recording + AI pipeline reliability at scale',
  'Inbound audio polish',
] as const;

/** Not shipped — label clearly on site */
export const ROADMAP_NOT_LIVE = [
  'AI receptionist (answers inbound calls)',
  'AI voice agents (outbound qualification)',
  'Public REST API + webhooks',
  'SOC 2 certification',
  'Bring-your-own-number porting',
] as const;

export const EDITORIAL_DISCLAIMER =
  'Editorial note: Competitor pricing and features reflect public list prices as of April 2026. Verify with each vendor before purchasing. GrowthDialer labels live vs roadmap features on our site — this article follows the same standard.';

export const NO_VANITY_METRICS =
  'We do not publish customer counts, star ratings, or performance guarantees we cannot verify. Start a free trial and judge the product on your own calls.';

export const AUTHOR_BIO =
  'Written by the GrowthDialer team from hands-on product testing and outbound practice. Live features are separated from roadmap items in every guide.';

export const BLOG_CTA =
  `Start a 7-day free trial, no credit card — dial, record, and test AI summaries on your own calls. Plans start at ${planPriceLine('starter')}.`;

/** @deprecated Use LIVE_TODAY — kept for older imports */
export const SHIPPED_TODAY = LIVE_TODAY;
