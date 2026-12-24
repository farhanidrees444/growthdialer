import { PLAN_PRICES, STARTING_PRICE, TRIAL_DAYS, usd } from './plan-pricing';
import { PRICES_CHECKED } from './public-prices';
import { LIMITS } from '@/lib/v2/plan';

/**
 * Every tool we compare ourselves with: the one source for /compare, /vs/[competitor] and the sitemap.
 *
 * Rules for a row:
 * - `facts` holds only what the tool's own pricing page (`source`) says on PRICES_CHECKED.
 *   Read the page again before changing a fact, and change the date when all have been read.
 * - Leave a fact out when the page does not say. The page then leaves the row out; it never guesses.
 * - `better` says honestly who should choose them, `ours` who should choose us.
 */

export type CompetitorCategory =
  | 'parallel-dialer'
  | 'power-dialer'
  | 'voip'
  | 'conversation-intelligence'
  | 'email';

export type FactKey = 'price' | 'seats' | 'trial' | 'lines' | 'summaries' | 'coaching' | 'crm';

export type PseoCompetitor = {
  slug: string;
  name: string;
  category: CompetitorCategory;
  /** One plain line on what the tool is */
  about: string;
  /** What people know it for: finishes "X is known for ..." */
  knownFor: string;
  /** Finishes "Choose X if ..." */
  better: string;
  /** Finishes "Choose GrowthDialer if ..." */
  ours: string;
  facts: Partial<Record<FactKey, string>>;
  source: string;
};

/**
 * The one URL for each comparison. Old /compare/vs-<slug> addresses
 * redirect here (next.config.ts), and /compare is the hub listing them all.
 */
export function comparePath(slug: string): string {
  return `/vs/${slug}`;
}

export const COMPETITOR_CATEGORY_LABELS: Record<CompetitorCategory, string> = {
  'parallel-dialer': 'Dialers that call several people at once',
  'power-dialer': 'Power dialers and calling CRMs',
  voip: 'Business phone systems',
  'conversation-intelligence': 'Sales engagement platforms',
  email: 'Cold email tools',
};

const PRO = PLAN_PRICES.find((p) => p.id === 'pro')!;

export const FACT_LABELS: Record<FactKey, string> = {
  price: 'Price for one person',
  seats: 'Smallest start',
  trial: 'Free trial',
  lines: 'Several calls at once',
  summaries: 'AI call summaries',
  coaching: 'Listen in on live calls',
  crm: 'CRM connection',
};

export const OUR_FACTS: Record<FactKey, string> = {
  price: `${STARTING_PRICE.monthly} a month, or ${STARTING_PRICE.annual} a month billed yearly`,
  seats: 'One person',
  trial: `${TRIAL_DAYS} days, no credit card`,
  lines: `Up to ${LIMITS.pro.lines}, on Pro at ${usd(PRO.monthly)} a month`,
  summaries: 'Growth and Pro',
  coaching: 'Not yet',
  crm: 'Not yet. CSV in and out today',
};

/** Tools in /vs/[slug] */
export const PSEO_COMPETITORS: PseoCompetitor[] = [
  {
    slug: 'nooks',
    name: 'Nooks',
    category: 'parallel-dialer',
    about: 'A sales floor in the browser: dialing several people at once, live coaching, sequences and account research in one platform.',
    knownFor: 'its virtual sales floor and live coaching',
    better: 'you run a bigger sales team, managers coach on live calls every day, and you need Salesforce or HubSpot connected from the first week.',
    ours: 'you want to see the price, start on your own today, and pay for the dialer without buying a whole platform.',
    facts: {
      price: 'Not published. Custom quote',
      trial: 'Not listed. Book a demo',
      lines: 'Yes',
      summaries: 'Yes',
      coaching: 'Yes, with whisper coaching',
      crm: 'HubSpot and Salesforce, both ways',
    },
    source: 'https://www.nooks.ai/pricing',
  },
  {
    slug: 'orum',
    name: 'Orum',
    category: 'parallel-dialer',
    about: 'A power and parallel dialer for sales teams, with a live sales floor and AI coaching.',
    knownFor: 'parallel dialing for large outbound teams',
    better: 'you have nine reps or more, want AI scorecards and a live floor, and are happy to go through a sales call to get a price.',
    ours: 'you are one person or a small team, or you want the price and a trial before you talk to anyone.',
    facts: {
      price: 'Not published. Request pricing',
      seats: '9 seats',
      trial: 'Yes, up to 500 dials',
      lines: 'Yes',
      summaries: 'Yes',
      coaching: 'Yes, on the live sales floor',
    },
    source: 'https://www.orum.com/pricing',
  },
  {
    slug: 'connectandsell',
    name: 'ConnectAndSell',
    category: 'parallel-dialer',
    about: 'A calling service where people help move each dial along and hand your rep the live conversation.',
    knownFor: 'human-assisted dialing',
    better: 'you want people working the phone menus and gatekeepers for you, and have the budget for a service like that.',
    ours: 'you want software your own reps run themselves, at a price you can read before you call anyone.',
    facts: {
      price: 'Not published. Contact sales',
      trial: 'One free test-drive day',
      lines: 'Yes, helped by people',
      summaries: 'Yes, call notes',
    },
    source: 'https://connectandsell.com/pricing',
  },
  {
    slug: 'kixie',
    name: 'Kixie',
    category: 'power-dialer',
    about: 'A calling and texting tool that works inside your CRM, with one-line and multi-line power dialers.',
    knownFor: 'calling from inside the CRM',
    better: 'your team lives in its CRM and needs calls logged there both ways today, or managers coach on live calls.',
    ours: 'you want prices on the page and call summaries inside the plan, and CSV is fine for your CRM for now.',
    facts: {
      price: 'Not published on their pricing page',
      trial: '7 days, no credit card',
      lines: 'Up to 4, on the multi-line plan',
      coaching: 'Yes, on every plan',
      crm: 'Both ways, on every plan',
    },
    source: 'https://www.kixie.com/pricing/',
  },
  {
    slug: 'phoneburner',
    name: 'PhoneBurner',
    category: 'power-dialer',
    about: 'A long-standing power dialer: one call after another, with voicemail drop and follow-up emails.',
    knownFor: 'straightforward power dialing',
    better: 'you want a proven one-line dialer with follow-up emails built in, and do not need to call several people at once.',
    ours: 'you want several calls at once, or call summaries at a lower price a seat.',
    facts: {
      price: '$165 a month, or $140 a month billed yearly',
      trial: 'Yes',
      summaries: 'On Professional and Premium',
    },
    source: 'https://www.phoneburner.com/pricing',
  },
  {
    slug: 'powerdialer',
    name: 'PowerDialer',
    category: 'power-dialer',
    about: 'An all-in-one calling screen with texts, email, scripts and a small CRM.',
    knownFor: 'one screen for calls, texts and email',
    better: 'you have at least three reps who need calls, texts and emails on one screen, connected to a CRM such as Salesforce or HubSpot.',
    ours: 'you are one or two people, or you want several calls at once with a transcript and a summary of each recorded one.',
    facts: {
      price: '$75 a month',
      seats: '3 users',
      trial: 'Not listed. Request a demo',
      crm: 'Salesforce, HubSpot, Zoho, Pipedrive and GoHighLevel',
    },
    source: 'https://powerdialer.com',
  },
  {
    slug: 'close',
    name: 'Close',
    category: 'power-dialer',
    about: 'A sales CRM with calling, email and texts built in.',
    knownFor: 'a CRM with calling inside it',
    better: 'you want the CRM and the dialer to be the same tool, with email and texts beside your calls.',
    ours: 'you already have a CRM you like and need the calling part. Several lines at once also costs less here.',
    facts: {
      price: '$109 a month for the plan with the power dialer, or $99 billed yearly',
      trial: '14 days, no credit card',
      lines: 'On Scale, $149 a month',
      summaries: 'Paid extra',
      coaching: 'On Scale',
      crm: 'It is the CRM',
    },
    source: 'https://close.com/pricing',
  },
  {
    slug: 'apollo',
    name: 'Apollo.io',
    category: 'power-dialer',
    about: 'A contact database with email sequences and a dialer attached.',
    knownFor: 'contact data and email sequences',
    better: 'your first problem is finding people to contact, and email does most of the work.',
    ours: 'you already have a list and your team wins on the phone.',
    facts: {
      price: 'Shown in their price calculator',
      trial: 'Free plan',
      lines: 'Yes, plan not stated',
    },
    source: 'https://www.apollo.io/pricing',
  },
  {
    slug: 'mojo',
    name: 'Mojo Dialer',
    category: 'power-dialer',
    about: 'A dialer made for real estate agents, with homeowner leads sold beside it.',
    knownFor: 'real estate prospecting',
    better: 'you sell homes and want expired listings and neighborhood data in the same place as the dialer.',
    ours: 'you sell anything else, or want recording and call summaries inside one plan.',
    facts: {
      price: '$89 for one line, plus $10 a user, each month',
      lines: '3 lines, $139 plus $10 a user',
      summaries: 'Included with the dialers',
      crm: 'Through Zapier and API Nation',
    },
    source: 'https://www.mojosells.com/pricing',
  },
  {
    slug: 'gohighlevel',
    name: 'GoHighLevel',
    category: 'power-dialer',
    about: 'An all-in-one marketing platform for agencies: funnels, email, texts and a CRM.',
    knownFor: 'running a whole agency from one platform',
    better: 'you need funnels, email, texts, calendars and client accounts in one bill, and calls are a small part of the day.',
    ours: 'your team calls all day. A dialer built only for calls is faster to work in than one tool in a very big box.',
    facts: {
      price: '$97 a month for the whole account',
      seats: 'Users are not limited',
      trial: '14 days',
      crm: 'It is the CRM',
    },
    source: 'https://www.gohighlevel.com/pricing',
  },
  {
    slug: 'readymode',
    name: 'Readymode',
    category: 'power-dialer',
    about: 'A predictive dialer with its own CRM, made for call centers.',
    knownFor: 'call center dialing with a CRM included',
    better: 'you run a call center floor and need predictive dialing and live monitoring.',
    ours: 'you are a sales team, not a call center, and want to try it yourself before you pay.',
    facts: {
      price: 'From $199 a license, each month',
      seats: 'One license',
      trial: 'Not listed. Book a demo',
      lines: 'Predictive dialer',
      coaching: 'Live floor monitoring',
      crm: 'Built in',
    },
    source: 'https://readymode.com/pricing/',
  },
  {
    slug: 'convoso',
    name: 'Convoso',
    category: 'power-dialer',
    about: 'A contact center platform with predictive and power dialing for high-volume lead teams.',
    knownFor: 'large-scale contact center dialing',
    better: 'you run a large contact center and need predictive dialing with a setup made for you.',
    ours: 'you want to sign up, upload a list and call today without a consultation.',
    facts: {
      price: 'Not published. Custom quote',
      trial: 'No. Live demos instead',
      lines: 'Predictive dialer',
      coaching: 'Real-time monitoring',
      crm: 'Popular CRMs, not named',
    },
    source: 'https://www.convoso.com/pricing/',
  },
  {
    slug: 'dandydialer',
    name: 'DandyDialer',
    category: 'power-dialer',
    about: 'An auto dialer for press-one and voice broadcast campaigns. You bring your own phone lines.',
    knownFor: 'voice broadcast campaigns',
    better: 'you run opt-in broadcast or press-one campaigns and already have your own phone lines.',
    ours: 'a real person talks on every call, and you want the numbers and minutes included.',
    facts: {
      price: '$89 a month for an account, phone lines not included',
      trial: 'Free plan, 50 calls a day',
    },
    source: 'https://dandydialer.com',
  },
  {
    slug: 'aircall',
    name: 'Aircall',
    category: 'voip',
    about: 'A cloud phone system for support and sales teams.',
    knownFor: 'being a phone system for the whole company',
    better: 'support and sales share one phone system and you need its long list of ready connections.',
    ours: 'your team mostly calls out from a list, or you are fewer than three people.',
    facts: {
      price: '$30 a month billed yearly. $50 with the power dialer',
      seats: '3 licenses',
      summaries: 'Professional, or paid extra',
    },
    source: 'https://www.aircall.io/pricing',
  },
  {
    slug: 'justcall',
    name: 'JustCall',
    category: 'voip',
    about: 'A business phone and texting system with sales dialers in its higher plans.',
    knownFor: 'calls and texts for sales and support',
    better: 'you need a shared phone and text line for sales and support, with a dialer on the side.',
    ours: 'the dialer is the main thing you are buying and you want to start with one person.',
    facts: {
      price: '$29 a month billed yearly. The power dialer starts on a higher plan',
      seats: '2 people',
      trial: '14 days, no credit card',
      lines: 'Predictive, up to 10 lines, on SalesPro',
      summaries: 'Paid extra on lower plans',
    },
    source: 'https://justcall.io/pricing/',
  },
  {
    slug: 'ringcentral',
    name: 'RingCentral',
    category: 'voip',
    about: 'A phone, video and messaging system for companies of every size.',
    knownFor: 'company phone systems',
    better: 'you need desk phones, video meetings and messaging for the whole company.',
    ours: 'you need reps to work through a call list. That is a different job from a company phone system.',
    facts: {
      price: '$30 a month, or $20 a month billed yearly',
      trial: '14 days',
      crm: 'From the Advanced plan',
    },
    source: 'https://www.ringcentral.com/office/plansandpricing.html',
  },
  {
    slug: 'dialpad',
    name: 'Dialpad',
    category: 'voip',
    about: 'Calls, meetings and messages in one app, with AI notes built in.',
    knownFor: 'company calls and meetings with AI notes',
    better: 'you want one app for the whole company’s calls, meetings and messages.',
    ours: 'reps call from a list all day and need the next call to start by itself.',
    facts: {
      price: 'Phone system from $15 a month. Sales product from $39 a month',
      trial: '14 days on the phone system',
      summaries: 'Yes',
      coaching: 'On higher sales plans',
      crm: 'Salesforce, HubSpot and Zoho on sales plans',
    },
    source: 'https://www.dialpad.com/pricing/',
  },
  {
    slug: 'krispcall',
    name: 'KrispCall',
    category: 'voip',
    about: 'A low-cost cloud phone system with numbers in many countries.',
    knownFor: 'low-cost international numbers',
    better: 'you need cheap numbers in many countries and light calling.',
    ours: 'calling a list is the work, and you want the dialer in the plan instead of added on.',
    facts: {
      price: '$15 a month, or $12 a month billed yearly. The power dialer is extra',
      trial: 'No. 14-day refund instead',
      summaries: 'From the Advance plan',
      coaching: 'Yes',
      crm: 'HubSpot, Salesforce and Pipedrive, by plan',
    },
    source: 'https://krispcall.com/pricing/',
  },
  {
    slug: 'salesloft',
    name: 'Salesloft',
    category: 'conversation-intelligence',
    about: 'A platform for sales sequences, deals and forecasts, with a dialer you can add.',
    knownFor: 'sales sequences and deal management',
    better: 'you run email and call sequences across a large team and need deals and forecasts in the same place.',
    ours: 'calls are what you need to fix, and you would rather not buy a platform to get a dialer.',
    facts: {
      price: 'Not published. Quote after a call',
      trial: 'Not listed',
      coaching: 'Managers can join calls, with the dialer add-on',
      crm: 'Yes, on every package',
    },
    source: 'https://www.salesloft.com/pricing',
  },
  {
    slug: 'outreach',
    name: 'Outreach',
    category: 'conversation-intelligence',
    about: 'A large sales platform for sequences, deals and forecasting, with a built-in dialer.',
    knownFor: 'enterprise sales sequences',
    better: 'you are a large sales team that needs sequences, deal reviews and forecasting in one platform.',
    ours: 'you want a dialer with a price on the page that one person can set up in a day.',
    facts: {
      price: 'Not published. Request pricing',
      trial: 'Not listed. Get a demo',
      summaries: 'For meetings and deals',
    },
    source: 'https://www.outreach.ai/pricing',
  },
  {
    slug: 'ringdna',
    name: 'RingDNA (now Revenue.io)',
    category: 'conversation-intelligence',
    about: 'A calling and coaching platform made for teams that work in Salesforce.',
    knownFor: 'calling inside Salesforce',
    better: 'your team works in Salesforce all day and wants live guidance on calls.',
    ours: 'you do not use Salesforce, or you want to start without a sales call.',
    facts: {
      price: 'Not published. Custom quote',
      trial: 'Not listed. Book a demo',
      lines: 'Predictive dialer, on every plan',
      summaries: 'From the second plan',
      coaching: 'Yes, on every plan',
      crm: 'Salesforce',
    },
    source: 'https://www.revenue.io/pricing',
  },
  {
    slug: 'smartlead',
    name: 'Smartlead',
    category: 'email',
    about: 'A cold email platform that also sells calling credits for its SmartDialer.',
    knownFor: 'sending cold email at scale',
    better: 'cold email is your main channel and you call only now and then.',
    ours: 'calls are your main channel. Many teams run both: email to open the door, the phone to walk through it.',
    facts: {
      price: '$39 a month for the account. Calling is a paid extra',
      trial: 'Yes, no credit card',
    },
    source: 'https://www.smartlead.ai/pricing',
  },
  {
    slug: 'instantly',
    name: 'Instantly',
    category: 'email',
    about: 'A cold email platform with a contact database.',
    knownFor: 'cold email',
    better: 'you want to book meetings by email.',
    ours: 'you want to book them by phone. The two do different jobs, and many teams use both.',
    facts: {
      price: '$47 a month, or $37.60 a month billed yearly',
      lines: 'Calling is not mentioned on their pricing page',
    },
    source: 'https://instantly.ai/pricing',
  },
];

export function getCompetitorBySlug(slug: string): PseoCompetitor | undefined {
  const normalized = slug.toLowerCase().trim();
  return PSEO_COMPETITORS.find((c) => c.slug === normalized);
}

export function getAllCompetitorSlugs(): string[] {
  return PSEO_COMPETITORS.map((c) => c.slug);
}

/** Only the rows their own page answers. */
export function getFactRows(competitor: PseoCompetitor) {
  return (Object.keys(FACT_LABELS) as FactKey[])
    .filter((key) => competitor.facts[key])
    .map((key) => ({ key, label: FACT_LABELS[key], ours: OUR_FACTS[key], theirs: competitor.facts[key]! }));
}

/** When the facts above were read. */
export const FACTS_CHECKED = PRICES_CHECKED;

export function getRelatedCompetitors(current: PseoCompetitor, limit = 4): PseoCompetitor[] {
  const others = PSEO_COMPETITORS.filter((c) => c.slug !== current.slug);
  return [
    ...others.filter((c) => c.category === current.category),
    ...others.filter((c) => c.category !== current.category),
  ].slice(0, limit);
}
