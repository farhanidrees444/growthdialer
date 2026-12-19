import 'server-only';
/**
 * Build-time facts from the product repo, written by scripts/sync-repo-data.mjs
 * (runs on postinstall / predev / prebuild) into generated/repo-data.json.
 */
import repoData from '@/generated/repo-data.json';
import { BILLING_CATALOG } from '@/lib/logic/billing';
import type { PriceTable } from '@/lib/logic/metrics';
import { auditPageSource, contentIssues, type ContentAudit } from '@/lib/logic/content';

export type FeatureStatus = 'live' | 'beta' | 'dev' | 'roadmap';

interface RepoData {
  generatedAt: string;
  available: boolean;
  features: { id: string; name: string; status: FeatureStatus }[] | null;
  posts: { slug: string; coLocatedOgImage: boolean; source: string }[] | null;
  comparePages: string[] | null;
  sitemapPaths: string[] | null;
  competitorSlugs: string[] | null;
  prices: Record<string, { name: string; monthly: number; annualBilled: number }> | null;
  trialDays?: number | null;
}

const data = repoData as unknown as RepoData;

export const REPO_SNAPSHOT_AT = data.generatedAt;
export const REPO_AVAILABLE = data.available;

/** Live plan prices from the product's catalog at build time; the bundled copy otherwise. */
export const PRICES: PriceTable = data.prices ?? BILLING_CATALOG;

/** Product trial length (lib/marketing/plan-pricing.ts TRIAL_DAYS); 7 when unknown. */
export const TRIAL_DAYS: number = data.trialDays ?? 7;

export const FEATURE_STATUS_LABEL: Record<FeatureStatus, string> = {
  live: 'Live',
  beta: 'Beta',
  dev: 'In development',
  roadmap: 'Roadmap',
};

export function features() {
  return data.features;
}

export interface BlogPostAudit extends ContentAudit {
  slug: string;
  path: string;
  inSitemap: boolean;
  issues: string[];
}

export function blogAudits(): BlogPostAudit[] | null {
  if (!data.posts) return null;
  const sitemap = new Set(data.sitemapPaths ?? []);
  return data.posts
    .map((p) => {
      const audit = auditPageSource(p.source, { coLocatedOgImage: p.coLocatedOgImage });
      const path = `/blog/${p.slug}`;
      const inSitemap = sitemap.has(path);
      const issues = contentIssues(audit);
      if (!inSitemap) issues.push('not in sitemap');
      return { ...audit, slug: p.slug, path, inSitemap, issues };
    })
    .sort((a, b) => (Date.parse(b.updated ?? '') || 0) - (Date.parse(a.updated ?? '') || 0));
}

export function contentCounts() {
  return {
    comparePages: data.comparePages?.length ?? null,
    competitorPages: data.competitorSlugs?.length ?? null,
    sitemapPaths: data.sitemapPaths?.length ?? null,
  };
}
