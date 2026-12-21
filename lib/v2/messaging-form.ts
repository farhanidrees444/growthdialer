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
