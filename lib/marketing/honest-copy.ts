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
  'Browser dialer: power and click-to-call on every plan, parallel on Pro',
  'Call recording on every plan; transcripts and AI summaries on Growth and Pro',
  'AI Receptionist that answers missed calls and takes a message (Growth and Pro)',
  'Inbox for missed calls and voicemail',
  'Lead import, call outcomes, notes, and one history per lead',
  'Reports per person: calls, pickups, talk time, best hours',
  'Team invites with owner, manager, and rep roles',
  'Number health from your own calls, with a daily cap per number',
  'Voicemail drop: leave your recorded message with one key',
  'Calling hours and a do-not-call list, checked before every call',
] as const;

/** In the product, still limited or being hardened */
export const BETA_TODAY = [
  'Text messages to US numbers (needs a carrier registration first)',
] as const;

/** Waitlist connectors and reliability work being built now */
export const IN_PROGRESS = [
  'HubSpot, then Salesforce and other CRM connectors (waitlist)',
  'Faster connect on the parallel dialer',
] as const;

/** Not shipped — label clearly on site */
export const ROADMAP_NOT_LIVE = [
  'Live coaching: listen in, whisper, join a call',
  'Sequences (call and wait steps)',
  'AI voice agents that place calls',
  'Public REST API + webhooks',
  'SOC 2 certification',
  'Bring-your-own-number porting',
] as const;

export const EDITORIAL_DISCLAIMER =
  'Editorial note: Competitor pricing and features reflect public list prices as of April 2026. Verify with each vendor before purchasing. GrowthDialer labels live vs roadmap features on our site — this article follows the same standard.';

export const NO_VANITY_METRICS =
  'We do not publish customer counts, star ratings, or performance guarantees we cannot verify. Start a free trial and judge the product on your own calls.';

export const AUTHOR_BIO =
  'Written by the GrowthDialer team from building and using our own dialer. Live features are separated from roadmap items in every guide.';

export const BLOG_CTA =
  `Start a 7-day free trial, no credit card — dial, record, and test AI summaries on your own calls. Plans start at ${planPriceLine('starter')}.`;

/** @deprecated Use LIVE_TODAY — kept for older imports */
export const SHIPPED_TODAY = LIVE_TODAY;
