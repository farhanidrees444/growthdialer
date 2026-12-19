/**
 * Crawl rules for search engines. Pure and dependency-free so the proxy,
 * robots.txt, the sitemap and tests share one definition.
 *
 * One marketing host: only https://growthdialer.com is indexable. The app
 * host, admin host and preview deployments serve the same marketing pages,
 * so every response there carries `X-Robots-Tag: noindex`. www is left alone:
 * it should 308 to the apex in the hosting domain settings, and if it were
 * ever the primary domain a noindex there would drop the whole site.
 */

export const MARKETING_ORIGIN = 'https://growthdialer.com';
export const MARKETING_HOSTNAME = 'growthdialer.com';

export const NOINDEX_HEADER_VALUE = 'noindex, nofollow';

/** Strip port and lower-case a Host header value. */
function normalizeHost(host: string | null | undefined): string {
  return (host ?? '').trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
}

/**
 * True when pages on this host must not be indexed: any growthdialer.com
 * subdomain except www (app., admin., …) and any Vercel preview URL. Local
 * hosts, the apex and www stay indexable.
 */
export function isNoindexHost(host: string | null | undefined): boolean {
  const h = normalizeHost(host);
  if (!h) return false;
  if (h === MARKETING_HOSTNAME || h === `www.${MARKETING_HOSTNAME}`) return false;
  if (h.endsWith(`.${MARKETING_HOSTNAME}`)) return true;
  if (h.endsWith('.vercel.app')) return true;
  return false;
}

/**
 * Paths crawlers should not fetch on the marketing host. Login and signup are
 * deliberately NOT listed: they carry a noindex meta tag, and crawlers must be
 * allowed to fetch them to see it. /integrations is a public marketing page.
 */
export const ROBOTS_DISALLOW: readonly string[] = [
  '/dashboard',
  '/dialer',
  '/leads',
  '/sequences',
  '/analytics',
  '/recordings',
  '/call-logs',
  '/numbers',
  '/my-numbers',
  '/incoming',
  '/settings',
  '/team',
  '/coaching',
  '/leaderboard',
  '/workspace',
  '/billing',
  '/billing-preview',
  '/checkout',
  '/pricing/success',
  '/accept-invite',
  '/forgot-password',
  '/reset-password',
  '/sentry-example-page',
  '/admin',
  '/api/',
  '/auth/',
];

/** Absolute marketing URL for a path ("/" → origin without trailing slash). */
export function marketingUrlFor(path: string): string {
  return `${MARKETING_ORIGIN}${path === '/' ? '' : path}`;
}
