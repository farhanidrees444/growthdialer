import type { MetadataRoute } from 'next';
import { MARKETING_ORIGIN, ROBOTS_DISALLOW } from '@/lib/marketing/crawl';

/**
 * Always points at the marketing host, even when served from the app host
 * (which is kept out of the index by the X-Robots-Tag header in proxy.ts).
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [...ROBOTS_DISALLOW],
    },
    sitemap: `${MARKETING_ORIGIN}/sitemap.xml`,
    host: MARKETING_ORIGIN,
  };
}
