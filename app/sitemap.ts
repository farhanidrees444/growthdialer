import type { MetadataRoute } from 'next';
import { MARKETING_ROUTES } from '@/lib/marketing/sitemap-routes';
import { PSEO_COMPETITORS } from '@/lib/marketing/pseo-competitors';
import { marketingUrlFor } from '@/lib/marketing/crawl';

/**
 * Canonical marketing URLs only, always on https://growthdialer.com — never
 * the app host. Each entry must be the page's own canonical URL and
 * indexable; redirects and noindex pages stay out. There is no lastmod: we do
 * not track real edit dates here, and Google ignores dates that are always "now".
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes = MARKETING_ROUTES.map((route) => ({
    url: marketingUrlFor(route.path),
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  const programmaticVsRoutes: MetadataRoute.Sitemap = PSEO_COMPETITORS.map((c) => ({
    url: marketingUrlFor(`/vs/${c.slug}`),
    changeFrequency: 'monthly' as const,
    priority: 0.72,
  }));

  return [...staticRoutes, ...programmaticVsRoutes];
}
