import 'server-only';
/**
 * Site doctor fetches: every sitemap page of the website plus the app's key
 * pages and health endpoint. Plain GETs with a timeout, a few at a time.
 */
import repoData from '@/generated/repo-data.json';
import { readEnv } from '@/lib/env';
import { htmlIssues, SITE_DOCTOR, type PageCheck } from '@/lib/logic/site-doctor';

const SITE = () => (readEnv('SITE_URL') ?? 'https://growthdialer.com').replace(/\/+$/, '');
const APP = () => (readEnv('PRODUCT_URL') ?? 'https://app.growthdialer.com').replace(/\/+$/, '');
const APP_PATHS = ['/login', '/signup', '/forgot-password', '/api/health'];

export function siteTargets(): { url: string; area: PageCheck['area'] }[] {
  const paths = ((repoData as { sitemapPaths?: string[] | null }).sitemapPaths ?? ['/']).slice(0, SITE_DOCTOR.maxPages);
  return [
    ...paths.map((p) => ({ url: `${SITE()}${p}`, area: 'site' as const })),
    ...APP_PATHS.map((p) => ({ url: `${APP()}${p}`, area: 'app' as const })),
  ];
}

async function checkOne(t: { url: string; area: PageCheck['area'] }): Promise<PageCheck> {
  const started = Date.now();
  try {
    const res = await fetch(t.url, {
      redirect: 'follow',
      cache: 'no-store',
      headers: { 'User-Agent': 'GrowthDialer-SiteDoctor/1.0 (+founder console)' },
      signal: AbortSignal.timeout(SITE_DOCTOR.timeoutMs),
    });
    const ms = Date.now() - started;
    let issues: string[] = [];
    if (t.area === 'site' && res.ok && (res.headers.get('content-type') ?? '').includes('text/html')) {
      issues = htmlIssues(await res.text());
    } else {
      await res.body?.cancel().catch(() => undefined);
    }
    return { url: t.url, area: t.area, status: res.status, ms, issues };
  } catch (err) {
    const name = err instanceof Error ? err.name : 'error';
    return { url: t.url, area: t.area, status: 0, ms: Date.now() - started, issues: [], error: name === 'TimeoutError' ? 'timeout' : name };
  }
}

/** Check all targets, 6 at a time. */
export async function crawlSite(): Promise<PageCheck[]> {
  const targets = siteTargets();
  const out: PageCheck[] = new Array(targets.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (next < targets.length) {
        const i = next++;
        out[i] = await checkOne(targets[i]);
      }
    }),
  );
  return out;
}
