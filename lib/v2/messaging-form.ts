/** Text messaging registration form: the fields, their choices, and the checks before saving. */

export const ENTITY_TYPES: Array<[string, string]> = [
  ['PRIVATE_PROFIT', 'Private company (LLC, Inc, partnership)'],
  ['PUBLIC_PROFIT', 'Publicly traded company'],
  ['NON_PROFIT', 'Non-profit'],
  ['SOLE_PROPRIETOR', 'Sole proprietor (no EIN)'],
];

export const INDUSTRIES: Array<[string, string]> = [
  ['PROFESSIONAL', 'Professional services'], ['TECHNOLOGY', 'Technology'], ['REAL_ESTATE', 'Real estate'],
  ['FINANCIAL', 'Financial services'], ['INSURANCE', 'Insurance'], ['HEALTHCARE', 'Healthcare'],
  ['RETAIL', 'Retail'], ['EDUCATION', 'Education'], ['CONSTRUCTION', 'Construction'],
  ['MANUFACTURING', 'Manufacturing'], ['HOSPITALITY', 'Hospitality'], ['TRANSPORTATION', 'Transportation'],
  ['ENERGY', 'Energy'], ['ENTERTAINMENT', 'Entertainment'], ['AGRICULTURE', 'Agriculture'],
  ['COMMUNICATION', 'Media and communication'], ['LEGAL', 'Legal'], ['HUMAN_RESOURCES', 'Staffing and recruiting'],
  ['NGO', 'Non-profit organisation'],
];

export const USE_CASES: Array<[string, string, string]> = [
  ['CUSTOMER_CARE', 'Follow-ups and customer conversations', 'Texts to people you already spoke to: confirmations, follow-ups, answers.'],
  ['MARKETING', 'Marketing and promotions', 'Offers and promotions to people who agreed to receive them.'],
  ['ACCOUNT_NOTIFICATION', 'Appointment and account reminders', 'Reminders and updates about a meeting, booking or account.'],
  ['MIXED', 'A mix, at low volume', 'Several of the above. Lowest monthly fee, lower daily limits.'],
];

export interface Business {
  entityType: string; legalName: string; brandName: string; ein: string; industry: string; website: string;
  phone: string; email: string; street: string; city: string; state: string; postalCode: string; country: string;
}
export interface UseCase {
  useCase: string; description: string; optIn: string; sample1: string; sample2: string; hasLinks: boolean; hasPhone: boolean;
}

export const EMPTY_BUSINESS: Business = {
  entityType: 'PRIVATE_PROFIT', legalName: '', brandName: '', ein: '', industry: 'PROFESSIONAL', website: '',
  phone: '', email: '', street: '', city: '', state: '', postalCode: '', country: 'US',
};
export const EMPTY_USE_CASE: UseCase = {
  useCase: 'CUSTOMER_CARE', description: '', optIn: '', sample1: '', sample2: '', hasLinks: false, hasPhone: false,
};

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const oneOf = (v: unknown, list: Array<[string, ...string[]]>, fallback: string) =>
  (typeof v === 'string' && list.some(([key]) => key === v) ? v : fallback);

/** Keeps only known fields, trimmed and capped. Never trusts the browser's shape. */
export function cleanBusiness(raw: unknown): Business {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    entityType: oneOf(r.entityType, ENTITY_TYPES, 'PRIVATE_PROFIT'),
    legalName: text(r.legalName, 120), brandName: text(r.brandName, 120),
    ein: text(r.ein, 20).replace(/[^0-9]/g, ''),
    industry: oneOf(r.industry, INDUSTRIES, 'PROFESSIONAL'),
    website: text(r.website, 200), phone: text(r.phone, 30), email: text(r.email, 160),
    street: text(r.street, 160), city: text(r.city, 80), state: text(r.state, 40).toUpperCase(),
    postalCode: text(r.postalCode, 12), country: 'US',
  };
}
export function cleanUseCase(raw: unknown): UseCase {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    useCase: oneOf(r.useCase, USE_CASES, 'CUSTOMER_CARE'),
    description: text(r.description, 1000), optIn: text(r.optIn, 1000),
    sample1: text(r.sample1, 500), sample2: text(r.sample2, 500),
    hasLinks: r.hasLinks === true, hasPhone: r.hasPhone === true,
  };
}

/** Field name → what is wrong, in words the user can act on. Empty object means ready. */
export function businessProblems(b: Business): Record<string, string> {
  const p: Record<string, string> = {};
  if (b.legalName.length < 2) p.legalName = 'Enter the legal business name, exactly as on your tax documents.';
  if (b.brandName.length < 2) p.brandName = 'Enter the name your customers know you by.';
  if (b.entityType !== 'SOLE_PROPRIETOR' && !/^\d{9}$/.test(b.ein)) p.ein = 'Enter your 9-digit EIN.';
  if (!/^https?:\/\/[^\s.]+\.[^\s]{2,}$/i.test(b.website)) p.website = 'Enter your website address, starting with https://';
  if (!/^\+1\d{10}$/.test(b.phone.replace(/[\s().-]/g, ''))) p.phone = 'Enter a US phone number with country code, for example +1 415 555 0100.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(b.email)) p.email = 'Enter a business email address.';
  if (b.street.length < 3) p.street = 'Enter the street address.';
  if (b.city.length < 2) p.city = 'Enter the city.';
  if (!/^[A-Z]{2}$/.test(b.state)) p.state = 'Enter the 2-letter state, for example CA.';
  if (!/^\d{5}(-\d{4})?$/.test(b.postalCode)) p.postalCode = 'Enter the 5-digit ZIP code.';
  return p;
}
export function problemsInUseCase(u: UseCase): Record<string, string> {
  const p: Record<string, string> = {};
  if (u.description.length < 40) p.description = 'Describe who you text and why, in at least 40 characters.';
  if (u.optIn.length < 40) p.optIn = 'Describe how people agree to get your texts, in at least 40 characters.';
  if (u.sample1.length < 20) p.sample1 = 'Write a real example message, at least 20 characters.';
  if (u.sample2.length < 20) p.sample2 = 'Write a second example message, at least 20 characters.';
  else if (u.sample2.toLowerCase() === u.sample1.toLowerCase()) p.sample2 = 'The two example messages must be different.';
  return p;
}

const PURPOSE: Record<string, string> = {
  CUSTOMER_CARE: 'follow-ups after a call, answers to questions and meeting details',
  MARKETING: 'offers and news from us',
  ACCOUNT_NOTIFICATION: 'appointment and account reminders',
  MIXED: 'follow-ups, reminders and occasional offers',
};

/** A first draft of the use case in the business's own name. The user edits it; nothing is sent by this. */
export function draftUseCase(b: Business, useCase: string): Pick<UseCase, 'description' | 'optIn' | 'sample1' | 'sample2'> {
  const name = b.brandName.trim() || b.legalName.trim() || 'our business';
  const purpose = PURPOSE[useCase] ?? PURPOSE.CUSTOMER_CARE;
  const marketing = useCase === 'MARKETING';
  return {
    description: marketing
      ? `${name} texts customers and prospects who signed up to hear from us. We send ${purpose}. Every text names ${name} and tells people how to stop.`
      : `${name} texts people our team has spoken with by phone. We send ${purpose}. Every text names ${name} and tells people how to stop.`,
    optIn: marketing
      ? `People enter their mobile number in the form on our website and tick a box that says they agree to receive texts from ${name}. The form states that message frequency varies, message and data rates may apply, and that they can reply STOP to opt out or HELP for help.`
      : `During a phone call we ask the person if we may text them the details. We only text people who say yes, and we note their agreement in our records. Our website privacy policy also explains this. They can reply STOP at any time to opt out, or HELP for help.`,
    sample1: marketing
      ? `${name}: this week only, 15% off your next order. Reply STOP to opt out.`
      : `Hi Sam, this is Ana from ${name}. Confirming our call tomorrow at 3 PM. Reply STOP to opt out.`,
    sample2: marketing
      ? `${name}: our new season is here. Reply YES for details, or STOP to opt out.`
      : `Hi Sam, Ana from ${name} again. Here are the details you asked for on our call. Reply STOP to opt out.`,
  };
}

export interface ReviewCheck { ok: boolean; text: string; fix?: string }

/** What carrier reviewers look at first, checked before anything is sent. */
export function reviewChecks(b: Business, u: UseCase): ReviewCheck[] {
  const name = b.brandName.trim().toLowerCase();
  const samples = [u.sample1, u.sample2].map((s) => s.toLowerCase());
  const written = samples.every((s) => s.trim().length > 0);
  const site = b.website.replace(/^https?:\/\/(www\.)?/i, '').split(/[/?#]/)[0].toLowerCase();
  const mail = b.email.split('@')[1]?.toLowerCase() ?? '';
  const freeMail = /^(gmail|yahoo|outlook|hotmail|icloud|aol|proton|protonmail)\./.test(mail);
  return [
    { ok: written && name.length > 1 && samples.every((s) => s.includes(name)), text: 'Your business name is in both examples', fix: 'Put your brand name in each example message.' },
    { ok: written && samples.every((s) => /\bstop\b/.test(s)), text: 'Both examples say how to stop', fix: 'End each example with "Reply STOP to opt out."' },
    { ok: written && !samples.some((s) => /\b(bit\.ly|tinyurl\.com|t\.co|goo\.gl|ow\.ly|is\.gd|rebrand\.ly|cutt\.ly)\b/.test(s)), text: 'No shortened links in the examples', fix: 'Use your full website address. Carriers block link shorteners.' },
    { ok: Boolean(site) && Boolean(mail) && !freeMail && (mail === site || mail.endsWith(`.${site}`) || site.endsWith(`.${mail}`)), text: 'Your business email is on your website’s domain', fix: site ? `Use an address that ends in @${site}. Free mail addresses are often refused.` : 'Add your website first.' },
    { ok: /\b(yes|agree|consent|opt in|opts in|sign up|signed up|tick|check)\b/i.test(u.optIn) && /\bstop\b/i.test(u.optIn), text: 'You explain how people agree and how they stop', fix: 'Say how a person says yes to your texts, and that they can reply STOP.' },
  ];
}

/** The two sentences carriers look for on the business's own website. */
export function websiteWording(b: Business, useCase: string): { consent: string; privacy: string } {
  const known = b.brandName.trim() || b.legalName.trim();
  const name = known || 'us';
  return {
    consent: `By giving us your phone number, you agree to receive text messages from ${name} about ${PURPOSE[useCase] ?? PURPOSE.CUSTOMER_CARE}. Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for help.`,
    privacy: `${known ? `${known} does` : 'We do'} not sell or share mobile phone numbers or text messaging consent with third parties or affiliates for marketing purposes.`,
  };
}
