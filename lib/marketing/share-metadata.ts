/**
 * Share metadata for public marketing pages: canonical URL, Open Graph and
 * Twitter cards with a share image on every page.
 *
 * Next.js merges metadata shallowly, so a page that sets its own `openGraph`
 * loses the root layout's share image, and a page without `alternates` used to
 * inherit the home page's canonical. Wrap every marketing page's metadata in
 * `withShareMeta` so each page states its own canonical, og:url, title,
 * description and image.
 *
 * Dependency-free (type import only) so it runs under node --test.
 */
import type { Metadata } from 'next';

/** Same value as MARKETING_ORIGIN in ./crawl (kept in sync by a test). */
export const SHARE_ORIGIN = 'https://growthdialer.com';
export const SITE_NAME = 'GrowthDialer';

export const DEFAULT_SHARE_IMAGE = {
  url: `${SHARE_ORIGIN}/og-image.png`,
  width: 1200,
  height: 630,
  alt: 'GrowthDialer: the AI sales dialer for outbound teams',
} as const;

type OgShape = Record<string, unknown> & { images?: unknown; url?: unknown; title?: unknown; description?: unknown };

function plainTitle(title: Metadata['title']): string | undefined {
  if (!title) return undefined;
  if (typeof title === 'string') return title;
  if ('absolute' in title && title.absolute) return title.absolute;
  if ('default' in title && title.default) return title.default;
  return undefined;
}

function canonicalOf(meta: Metadata): string | undefined {
  const c = meta.alternates?.canonical;
  if (!c) return undefined;
  if (typeof c === 'string') return c;
  if (c instanceof URL) return c.toString();
  return c.url ? c.url.toString() : undefined;
}

/** Absolute marketing URL for a path ("/" → origin without trailing slash). */
export function shareUrlFor(path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${SHARE_ORIGIN}${p === '/' ? '' : p}`;
}

/**
 * Fill in canonical, Open Graph and Twitter fields a page left out. Values the
 * page already sets win. `path` is used only when the page has no canonical.
 */
export function withShareMeta(meta: Metadata, path?: string): Metadata {
  const canonical = canonicalOf(meta) ?? (path !== undefined ? shareUrlFor(path) : undefined);
  const og = (meta.openGraph ?? {}) as OgShape;
  const tw = (meta.twitter ?? {}) as OgShape;
  const title = (og.title as string | undefined) ?? plainTitle(meta.title);
  const description = (og.description as string | undefined) ?? meta.description ?? undefined;
  const images = og.images ?? [DEFAULT_SHARE_IMAGE];

  return {
    ...meta,
    alternates: canonical ? { ...meta.alternates, canonical } : meta.alternates,
    openGraph: {
      siteName: SITE_NAME,
      locale: 'en_US',
      type: 'website',
      ...og,
      url: (og.url as string | undefined) ?? canonical,
      title,
      description,
      images,
    } as Metadata['openGraph'],
    twitter: {
      card: 'summary_large_image',
      ...tw,
      title: (tw.title as string | undefined) ?? title,
      description: (tw.description as string | undefined) ?? description,
      images: tw.images ?? images,
    } as Metadata['twitter'],
  };
}
