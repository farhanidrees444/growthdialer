/**
 * Shared marketing copy deck — GrowthDialer premium redo.
 * Rules: specific over generic, benefit-led, zero fluff.
 * HARD RULE: no invented traction, revenue, user counts, names, or logos.
 */
import { APP_SIGNIN, APP_SIGNUP } from '@/lib/marketing/navigation';
import { FEATURES } from '@/lib/marketing/feature-status';
import { ANNUAL_DISCOUNT_PCT, PLAN_PRICES, TRIAL_DAYS, usd } from '@/lib/marketing/plan-pricing';

export { APP_SIGNIN, APP_SIGNUP };

export const RISK_BULLETS = [
  '7-day free trial',
  'No credit card required',
  'Cancel anytime',
] as const;

export const HERO = {
  eyebrow: 'Parallel dialing is live',
  eyebrowHref: '/features',
  title: (
    <>
      Your reps were hired to <span className="text-[#6d28d9]">talk.</span>{' '}
      <br />
      Not to type.
    </>
  ),
  lede: 'GrowthDialer puts five lines on every rep, transcribes every call, and writes the notes and follow-ups — while your CRM stays exactly where it is.',
  primaryCta: { label: 'Start free trial', href: APP_SIGNUP },
  secondaryCta: { label: 'Take the product tour', href: '/demo' },
} as const;

export const PROOF = {
  eyebrow: 'Radical honesty',
  title: (
    <>
      Four pillars. Three live —<br className="hidden sm:block" /> one on the roadmap.
    </>
  ),
  lede: 'No vaporware, no demo checkboxes. If it isn’t live, it’s labeled — right here, before you sign up.',
  pillars: [
    {
      name: 'Dialing',
      status: FEATURES.powerDialer.status,
      fact: '3 modes · 5 parallel lines',
      body: 'Power, parallel, and click-to-call — in your browser, on every plan, from the first call.',
    },
    {
      name: 'Call intelligence',
      status: FEATURES.conversationIntelligence.status,
      fact: '8 dispositions · AI briefs',
      body: 'Transcription, summaries, sentiment, and live coaching (listen, whisper, barge) on recorded calls.',
    },
    {
      name: 'Number health',
      status: FEATURES.numberHealth.status,
      fact: 'Spam-risk scoring',
      body: 'Every number you own, scored for spam risk and watched continuously.',
    },
    {
      name: 'AI receptionist',
      status: FEATURES.aiReceptionist.status,
      fact: 'Not available yet',
      body: 'Answering, routing, and booking when your team can’t pick up. It is on the roadmap and deliberately not on the pricing page.',
    },
  ],
  facts: ['3 dialing modes', '8 dispositions', '5 parallel lines', '7-day trial'],
} as const;

export const POSITIONING = {
  line: 'All-in-one platforms treat calling as a checkbox. Multichannel tools own the inbox. GrowthDialer owns the call.',
} as const;

export const STACK_BAND = {
  eyebrow: 'Fits your stack',
  title: 'Your CRM stays. We handle the calls.',
  lede: 'GrowthDialer is the calling layer — not another system of record. HubSpot syncs today; everything else below is honestly labeled, and every call stays logged and exportable either way.',
  items: [
    { name: 'HubSpot', status: FEATURES.hubspot.status },
    { name: 'Salesforce', status: FEATURES.salesforce.status },
    { name: 'Zapier', status: FEATURES.zapier.status },
    { name: 'Slack', status: FEATURES.slack.status },
    { name: 'Webhooks', status: FEATURES.webhooks.status },
    { name: 'API', status: FEATURES.publicApi.status },
  ],
} as const;

export const PERSONAS = {
  eyebrow: "Who it's for",
  title: 'Built for the people who live on the phone.',
  cards: [
    {
      role: 'SDRs',
      headline: 'Book more meetings per hour.',
      body: 'Parallel dialing and one-click dispositions turn a list of 200 names into a day of real conversations.',
    },
    {
      role: 'Account executives',
      headline: 'Walk into every call prepared.',
      body: 'AI briefs from previous calls mean you never open with “so, where were we?” again.',
    },
    {
      role: 'Sales managers',
      headline: 'Coach from evidence, not anecdotes.',
      body: 'Listen live, read the AI summary, and know exactly which rep needs help with what.',
    },
    {
      role: 'Founders',
      headline: 'Sell like a team of ten.',
      body: 'One founder, one list, one dialer — with the follow-up discipline of an entire ops team.',
    },
    {
      role: 'Lead generation agencies',
      headline: 'Run outbound for more clients without multiplying admin work.',
      body: 'Keep calling workflows, recordings, and conversation intelligence organized as your client roster grows.',
    },
  ],
} as const;

export const TRUST = {
  eyebrow: 'Why teams switch',
  title: 'All-in-ones give you fifty tools and one mediocre dialer.',
  lede: 'We made the opposite trade. One surface — the call — engineered deeper than anyone else in the category.',
  items: [
    {
      title: 'Voice-first by design',
      body: 'Every screen serves the conversation: dial, talk, disposition, follow up. Nothing in the product exists to upsell you a funnel builder.',
    },
    {
      title: 'Plays well with your CRM',
      body: 'HubSpot syncs calls today; Salesforce and Zapier are in development, and webhooks are on the roadmap. Until then, every call is logged and exportable — no migration, no duplicate records.',
    },
    {
      title: 'Compliance controls built in',
      body: 'DNC flags pull a lead out of every queue, calling-hours filtering skips leads outside their local calling window, and every call keeps its recording and disposition as an audit trail.',
    },
  ],
} as const;

export const HOW_IT_WORKS = {
  eyebrow: 'Get started',
  title: 'Three steps to your first call.',
  steps: [
    {
      title: 'Import your list',
      body: 'Upload a CSV or sync HubSpot. Leads, owners, and call history come with it — done in minutes.',
    },
    {
      title: 'Connect a number',
      body: 'Buy local numbers in-app in a few clicks. Health scoring starts immediately.',
    },
    {
      title: 'Dial',
      body: 'Pick power, parallel, or click-to-call. Transcripts and AI briefs start on the very first call.',
    },
  ],
} as const;

const PLAN_TAGS = {
  starter: 'For solo reps getting started',
  growth: 'For teams running daily outbound',
  pro: 'For orgs that live on the phone',
} as const;

/** Prices come from the billing catalog — never hardcode them here. */
export const PRICING_TEASER = {
  eyebrow: 'Pricing',
  title: 'One seat. The whole dialer.',
  lede: `Simple per-seat pricing, billed monthly or annually. Save ${ANNUAL_DISCOUNT_PCT}% with annual billing.`,
  plans: PLAN_PRICES.map((p) => ({
    name: p.name,
    monthly: usd(p.monthly),
    annual: usd(p.annual),
    tag: PLAN_TAGS[p.id],
    popular: p.id === 'growth',
  })),
  cta: { label: 'See full pricing', href: '/pricing' },
} as const;

export const FAQS = [
  {
    q: 'Is there really a free trial?',
    a: `Yes. Every new account gets ${TRIAL_DAYS} days with the full product, and you don’t need a credit card to start. When the trial ends, you choose a plan and seat count at checkout — nothing is charged before that.`,
  },
  {
    q: 'Do I need special hardware or a phone system?',
    a: 'No. Calls run in your browser, so a computer and a headset are all you need. You buy local numbers inside the app and can start dialing the same day.',
  },
  {
    q: 'Will GrowthDialer replace my CRM?',
    a: 'No, and it doesn’t try to. GrowthDialer is where your reps make calls; your CRM stays your system of record. HubSpot is connected today and logs each call when it’s dispositioned. More connectors are in development, and every call stays exportable in the meantime.',
  },
  {
    q: 'How do you handle call compliance?',
    a: 'We give you controls and records, not a certificate. When a lead is flagged Do Not Call, it’s removed from every dialing queue. The dialer can skip leads outside their local calling hours, and every call keeps its recording and disposition history as an audit trail. You remain responsible for your own consent and calling rules.',
  },
  {
    q: 'Which GrowthDialer features are live today?',
    a: 'Browser calling with power and parallel dialing, call recording, AI transcription and call summaries, and live coaching where managers can listen, whisper, or barge into a call. Lead management, analytics, number health scoring, and the HubSpot integration are live too.',
  },
  {
    q: 'Which features are on the roadmap?',
    a: 'AI voice agents, an AI receptionist, a public API and webhooks, buyer-intent signals, and multichannel outreach. More CRM connectors, starting with Salesforce, are in development. None of these are live yet. The roadmap page shows what’s next and what has already shipped.',
  },
  {
    q: 'Does GrowthDialer support inbound calls?',
    a: 'Yes. Inbound calls ring in the browser and are logged with their recordings, just like outbound calls. Inbound is newer than outbound and we’re still polishing it. An AI receptionist that answers when nobody can is on the roadmap, not live.',
  },
  {
    q: 'Which CRM integrations are currently live?',
    a: 'HubSpot is live: connect it once and calls are logged to the contact when you disposition them. Salesforce, Zapier, and Slack are in development, and webhooks and a public API are on the roadmap. Until they ship, your calls and recordings stay in GrowthDialer and can be exported.',
  },
  {
    q: 'Is the AI receptionist included?',
    a: 'No. The AI receptionist is on the roadmap and isn’t part of any plan today. What you do get is AI transcription, call summaries, and sentiment on recorded calls.',
  },
  {
    q: 'Can I use my existing phone numbers?',
    a: 'Not yet. Today you buy local numbers inside the app, and each one gets spam-risk and reputation scoring. Moving numbers you already own into GrowthDialer is on the roadmap.',
  },
] as const;

export const FINAL_CTA = {
  title: 'Start your 7-day trial.',
  lede: 'Every call transcribed, briefed, and logged. No credit card, no sales call required.',
  primaryCta: { label: 'Start free trial', href: APP_SIGNUP },
  secondaryCta: { label: 'Talk to sales', href: '/contact-sales' },
} as const;

export const FOOTER_TAGLINE =
  'The AI dialer for teams that close on calls. Dial, transcribe, and follow up — from one screen.';
