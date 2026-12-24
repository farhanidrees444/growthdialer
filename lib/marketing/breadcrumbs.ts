/**
 * BreadcrumbList structured data for nested marketing pages.
 *
 * Pure helper so it runs under node --test and in server or client components.
 * Every trail starts at Home; paths are site-relative ("/blog/x") and become
 * absolute URLs on the marketing host.
 */

export const BREADCRUMB_SITE = 'https://growthdialer.com';

export type Crumb = { name: string; path: string };

function absolute(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  const clean = path.startsWith('/') ? path : `/${path}`;
  return clean === '/' ? BREADCRUMB_SITE : `${BREADCRUMB_SITE}${clean.replace(/\/+$/, '')}`;
}

/** Home first, then the given crumbs in order. Empty names are dropped. */
export function breadcrumbJsonLd(crumbs: Crumb[]): Record<string, unknown> {
  const trail: Crumb[] = [{ name: 'Home', path: '/' }, ...crumbs.filter((c) => c.name.trim())];
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name.trim(),
      item: absolute(c.path),
    })),
  };
}
