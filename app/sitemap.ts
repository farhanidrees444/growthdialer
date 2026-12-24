import type { MetadataRoute } from 'next';
import { MARKETING_ROUTES } from '@/lib/marketing/sitemap-routes';
import { PSEO_COMPETITORS } from '@/lib/marketing/pseo-competitors';
import { marketingUrlFor } from '@/lib/marketing/crawl';

/**
 * Canonical marketing URLs only, always on https://growthdialer.com — never
 * the app host. Each entry must be the page's own canonical URL and
 * indexable; redirects and noindex pages stay out.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes = MARKETING_ROUTES.map((route) => ({
    url: marketingUrlFor(route.path),
    lastModified: new Date(),
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  const programmaticVsRoutes: MetadataRoute.Sitemap = PSEO_COMPETITORS.map((c) => ({
    url: marketingUrlFor(`/vs/${c.slug}`),
    lastModified: new Date(),
    changeFrequency: 'monthly' as const,
    priority: c.sitemapPriority ?? 0.72,
  }));

  return [...staticRoutes, ...programmaticVsRoutes];
}
