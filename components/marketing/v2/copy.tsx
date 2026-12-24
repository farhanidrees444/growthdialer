/**
 * Shared marketing copy deck — GrowthDialer premium redo.
 * Rules: specific over generic, benefit-led, zero fluff.
 * HARD RULE: no invented traction, revenue, user counts, names, or logos.
 */
import { APP_SIGNIN, APP_SIGNUP } from '@/lib/marketing/navigation';
import { FEATURES } from '@/lib/marketing/feature-status';
import { LIMITS } from '@/lib/v2/plan';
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
  lede: 'Spend your day in conversations, not dial tones. GrowthDialer dials your list for you, one after another or up to five at once on Pro. On Growth and Pro it writes the transcript and the summary, and answers the calls you miss.',
  primaryCta: { label: 'Start free trial', href: APP_SIGNUP },
  secondaryCta: { label: 'Take the product tour', href: '/demo' },
} as const;

export const PROOF = {
  eyebrow: 'Radical honesty',
  title: (
    <>
      Four pillars.<br className="hidden sm:block" /> All of them live.
    </>
  ),
  lede: 'No vaporware, no demo checkboxes. If it isn’t live, it’s labeled — right here, before you sign up.',
  pillars: [
    {
      name: 'Dialing',
      status: FEATURES.powerDialer.status,
      fact: '3 modes · 5 parallel lines',
      body: 'Get through your list faster in your browser: power dialing and click-to-call on every plan, parallel dialing (up to 5 lines) on Pro.',
    },
    {
      name: 'Call notes',
      status: FEATURES.conversationIntelligence.status,
      fact: 'Transcript and AI summary',
      body: 'Know what was said without replaying the call. On Growth and Pro, every recorded call gets a transcript and a short summary on the lead.',
    },
    {
      name: 'Number health',
      status: FEATURES.numberHealth.status,
      fact: '100 calls a day per number',
      body: 'See how often people pick up on each number, and which one needs a rest. A daily cap keeps any one number from being overused.',
    },
    {
      name: 'AI Receptionist',
      status: FEATURES.aiReceptionist.status,
      fact: 'On Growth and Pro',
      body: 'Answers the calls you miss, in English. It asks who is calling, why, and when to call back, and puts the message in your Inbox.',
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
  lede: 'GrowthDialer is where the calls happen, not another CRM. Bring your list in as a CSV and take calls and leads out the same way. Direct connections are being built, starting with HubSpot.',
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
      body: 'Spend the day talking instead of waiting on rings: the next call starts by itself, or up to five ring at once on Pro, and one click saves the outcome.',
    },
    {
      role: 'Account executives',
      headline: 'Walk into every call prepared.',
      body: 'Pick up where you left off — the lead’s call history and notes are on screen before you dial.',
    },
    {
      role: 'Sales managers',
      headline: 'Coach from evidence, not anecdotes.',
      body: 'See calls, pickups, and talk time for each rep, then open the recording. On Growth and Pro you can read the transcript and summary instead.',
    },
    {
      role: 'Founders',
      headline: 'Do outbound without an ops team.',
      body: 'Make your own sales calls without the admin — dial from the browser, and each call and outcome is logged to the lead.',
    },
    {
      role: 'Lead generation agencies',
      headline: 'Run outbound for more clients without multiplying admin work.',
      body: 'Keep each client’s calls, recordings, and outcomes organized as your roster grows.',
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
      body: 'Import your list from any CRM as a CSV and export calls and leads the same way. HubSpot, Salesforce, and Zapier connections are in development.',
    },
    {
      title: 'Compliance controls built in',
      body: 'A Do Not Call flag takes a lead out of every queue, calls outside 8 AM to 9 PM on the lead’s own clock are stopped, and every call keeps its outcome as a record.',
    },
  ],
} as const;

export const HOW_IT_WORKS = {
  eyebrow: 'Get started',
  title: 'Three steps to your first call.',
  steps: [
    {
      title: 'Import your list',
      body: 'Start calling the list you already have — upload a CSV of your leads.',
    },
    {
      title: 'Connect a number',
      body: 'Show up as a local call — buy a local number inside the app and call the same day.',
    },
    {
      title: 'Dial',
      body: 'Press start and the list calls itself. On Pro you can also call up to five people at once.',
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
    a: `Yes. Every new account gets ${TRIAL_DAYS} days and 50 minutes of calls to the US and Canada with the power dialer, from a GrowthDialer number, and you don’t need a credit card to start. Your own number, recording, transcripts, parallel dialing and the AI Receptionist come with the paid plans. When the trial ends, you choose a plan and seat count at checkout — nothing is charged before that.`,
  },
  {
    q: 'Do I need special hardware or a phone system?',
    a: 'No. Calls run in your browser, so a computer and a headset are all you need. You buy local numbers inside the app and can start dialing the same day.',
  },
  {
    q: 'Will GrowthDialer replace my CRM?',
    a: 'No, and it doesn’t try to. GrowthDialer is where your reps make calls; your CRM stays your system of record. Today you bring lists in and take calls out as CSV files. A direct HubSpot connection is in development.',
  },
  {
    q: 'How do you handle call compliance?',
    a: 'We give you controls and records, not a certificate. When a lead is flagged Do Not Call, it’s removed from every dialing queue. Before every call the dialer checks the lead’s local time and stops calls outside 8 AM to 9 PM. Every call keeps its outcome and, if you record, its recording. You remain responsible for your own consent and calling rules.',
  },
  {
    q: 'Which GrowthDialer features are live today?',
    a: 'Browser calling with power and parallel dialing, call recording, transcripts and AI summaries, voicemail drop, an Inbox for missed calls, and the AI Receptionist. Lead lists, reports, team roles, and number health are live too. Some are part of a plan: parallel dialing is on Pro; transcripts, summaries, and the Receptionist are on Growth and Pro.',
  },
  {
    q: 'Which features are on the roadmap?',
    a: 'AI agents that place calls, live coaching (listen in, whisper, join a call), call sequences, a public API and webhooks, and buyer-intent signals. CRM connections, starting with HubSpot, are in development. None of these are live yet. The roadmap page shows what’s next and what has already shipped.',
  },
  {
    q: 'Does GrowthDialer support inbound calls?',
    a: 'Yes. Inbound calls ring in the browser first, then on your own phone if you add one. If nobody picks up, the caller reaches your voicemail, or the AI Receptionist on Growth and Pro. Every missed call waits in your Inbox.',
  },
  {
    q: 'Which CRM integrations are currently live?',
    a: 'None yet. HubSpot, Salesforce, Zapier, and Slack are in development, and webhooks and a public API are on the roadmap. Until they ship, you import leads and export leads and calls as CSV files, which every CRM can read.',
  },
  {
    q: 'Is the AI Receptionist included?',
    a: `Yes, on paid Growth (${LIMITS.growth.receptionistMinutes} minutes a month) and Pro (${LIMITS.pro.receptionistMinutes} minutes a month). It answers the calls you miss, in English, takes a message, and puts it in your Inbox. It does not book meetings or pass calls on. When the minutes are used up, missed calls go to voicemail until the next month.`,
  },
  {
    q: 'Can I use my existing phone numbers?',
    a: 'Not yet. Today you buy local numbers inside the app. You can have missed calls ring on the phone you already own. Moving numbers you own into GrowthDialer is on the roadmap.',
  },
] as const;

export const FINAL_CTA = {
  title: 'Start your 7-day trial.',
  lede: 'Dial up to five lines at once and get a transcript of every recorded call. No credit card, no sales call needed.',
  primaryCta: { label: 'Start free trial', href: APP_SIGNUP },
  secondaryCta: { label: 'Talk to sales', href: '/contact-sales' },
} as const;

export const FOOTER_TAGLINE =
  'The AI dialer for teams that close on calls. Dial, transcribe, and follow up — from one screen.';
