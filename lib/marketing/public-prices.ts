/**
 * What other dialers publish about their price, read from their own pricing
 * pages on the day below. Read the pages again before changing the date.
 */
export const PRICES_CHECKED = '24 December 2026';

export const OTHER_DIALERS = [
  { name: 'Salesfinity', plan: 'Silver, up to 5 lines', price: '$200', unit: 'a license, each month', start: 'Free trial online', source: 'https://salesfinity.ai/pricing' },
  { name: 'Orum', plan: 'Parallel dialer included', price: null, unit: 'Price on request, 9 seats or more', start: 'Request pricing', source: 'https://www.orum.com/pricing' },
  { name: 'Nooks', plan: 'Parallel dialer included', price: null, unit: 'Custom quote', start: 'Book a demo', source: 'https://www.nooks.ai/pricing' },
] as const;
