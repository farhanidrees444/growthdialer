/**
 * Site doctor (Paul's sub-agent): checks every public page of the website and
 * the app's key pages for errors, slowness and broken SEO basics.
 *
 * Pure logic so it runs under node --test; fetching lives in lib/data/site-check.ts.
 */
import type { FindingDraft } from './agents.ts';

export interface PageCheck {
  url: string;
  /** 'site' = marketing page (SEO checked), 'app' = product page or API (status only). */
  area: 'site' | 'app';
  /** HTTP status, or 0 when the request failed or timed out. */
  status: number;
  ms: number;
  /** SEO problems found in the HTML (site pages only). */
  issues: string[];
  error?: string | null;
}

export const SITE_DOCTOR = {
  slowMs: 3000,
  timeoutMs: 10_000,
  maxPages: 80,
  maxSeoFindings: 15,
};

/** SEO basics a public page must have. */
export function htmlIssues(html: string): string[] {
  const out: string[] = [];
  const head = html.slice(0, 200_000);
  const title = /<title[^>]*>([^<]*)<\/title>/i.exec(head)?.[1]?.trim() ?? '';
  if (!title) out.push('missing <title>');
  else if (title.length > 70) out.push(`title too long (${title.length} chars)`);
  const metaContent = (name: string) => {
    const re = new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]*>`, 'i');
    const tag = re.exec(head)?.[0];
    return tag ? (/content=["']([^"']*)["']/i.exec(tag)?.[1] ?? '').trim() : null;
  };
  const desc = metaContent('description');
  if (!desc) out.push('missing meta description');
  if (!/<link[^>]+rel=["']canonical["'][^>]*>/i.test(head)) out.push('missing canonical link');
  const robots = metaContent('robots');
  if (robots && /noindex/i.test(robots)) out.push('page is set to noindex');
  if (!metaContent('og:image')) out.push('missing share image (og:image)');
  if (!/<h1[\s>]/i.test(html)) out.push('no <h1> heading');
  return out;
}

function pathOf(url: string): string {
  try {
    const u = new URL(url);
    return `${u.host}${u.pathname}`;
  } catch {
    return url;
  }
}

export function siteDoctorRules(pages: PageCheck[] | null, now: number): FindingDraft[] {
  if (!pages) return [];
  const out: FindingDraft[] = [];
  const day = new Date(now).toISOString().slice(0, 10);

  for (const p of pages) {
    const where = pathOf(p.url);
    if (p.status === 0 || p.status >= 400) {
      const down = p.status === 0 || p.status >= 500;
      out.push({
        agent: 'paul',
        kind: 'page_broken',
        category: 'tech',
        title: `${where} ${p.status === 0 ? 'did not answer' : `returns ${p.status}`}`,
        detailsMd: [
          `- Checked: ${p.url}`,
          `- Result: ${p.status === 0 ? `no answer within ${SITE_DOCTOR.timeoutMs / 1000}s${p.error ? ` (${p.error})` : ''}` : `HTTP ${p.status}`}`,
          `- Area: ${p.area === 'site' ? 'website' : 'app'}`,
          '',
          down ? 'Visitors see an error page right now.' : 'The page is missing or blocked; links to it are broken.',
        ].join('\n'),
        evidence: { url: p.url, status: p.status, ms: p.ms, error: p.error ?? null },
        confidence: down ? 95 : 85,
        dedupeKey: `paul:page_broken:${p.url}:${p.status}`,
        needsYou: true,
        proposal: down ? 'Check the latest deploy and the server logs, then roll back if needed.' : 'Restore the page or remove links to it and from the sitemap.',
        subjectRef: p.url,
      });
      continue;
    }
    if (p.ms >= SITE_DOCTOR.slowMs) {
      out.push({
        agent: 'paul',
        kind: 'page_slow',
        category: 'tech',
        title: `${where} is slow (${(p.ms / 1000).toFixed(1)} s)`,
        detailsMd: `- Checked: ${p.url}\n- Response time: ${p.ms} ms (limit ${SITE_DOCTOR.slowMs} ms)\n\nSlow pages lose visitors and ranking.`,
        evidence: { url: p.url, ms: p.ms },
        confidence: 70,
        dedupeKey: `paul:page_slow:${p.url}:${day}`,
        needsYou: false,
        proposal: 'Look at what the page loads on the server (data calls, large images).',
        subjectRef: p.url,
      });
    }
  }

  const seo = pages.filter((p) => p.area === 'site' && p.status >= 200 && p.status < 300 && p.issues.length > 0);
  for (const p of seo.slice(0, SITE_DOCTOR.maxSeoFindings)) {
    out.push({
      agent: 'paul',
      kind: 'page_seo',
      category: 'marketing',
      title: `${pathOf(p.url)}: ${p.issues.length} page issue${p.issues.length === 1 ? '' : 's'}`,
      detailsMd: p.issues.map((i) => `- ${i}`).join('\n'),
      evidence: { url: p.url, issues: p.issues },
      confidence: p.issues.some((i) => i.includes('noindex')) ? 90 : 70,
      dedupeKey: `paul:page_seo:${p.url}:${[...p.issues].sort().join('|').slice(0, 120)}`,
      needsYou: p.issues.some((i) => i.includes('noindex')),
      proposal: 'Fix the page metadata in the site code and redeploy.',
      subjectRef: p.url,
    });
  }
  return out;
}

/** Kinds this sub-agent owns; stored findings of these kinds stay open between crawls. */
export const SITE_DOCTOR_KINDS = ['page_broken', 'page_slow', 'page_seo'];
