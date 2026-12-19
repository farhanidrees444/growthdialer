/**
 * Server-only: reads marketing page sources from the deployment bundle for
 * the admin Content section. next.config.ts traces these files into the
 * /admin/content function (outputFileTracingIncludes); if they are missing
 * the loader returns null and the page says so.
 */
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { auditPageSource, type ContentAudit } from '@/lib/admin/content';
import { MARKETING_ROUTES } from '@/lib/marketing/sitemap-routes';
import { PSEO_COMPETITORS } from '@/lib/marketing/pseo-competitors';

export interface BlogPostAudit extends ContentAudit {
  slug: string;
  path: string;
  inSitemap: boolean;
}

export interface ContentData {
  posts: BlogPostAudit[] | null;
  comparePages: number | null;
  vsPages: number;
  sitemapPaths: number;
}

const MARKETING_DIR = path.join(process.cwd(), 'app', '(marketing)');

async function exists(p: string): Promise<boolean> {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

export async function loadContent(): Promise<ContentData> {
  const sitemap = new Set(MARKETING_ROUTES.map((r) => r.path));
  const blogDir = path.join(MARKETING_DIR, 'blog');

  let posts: BlogPostAudit[] | null = null;
  try {
    const entries = await readdir(blogDir, { withFileTypes: true });
    const dirs = entries.filter((e) => e.isDirectory() && !e.name.startsWith('[') && !e.name.startsWith('_'));
    posts = await Promise.all(
      dirs.map(async (d) => {
        const dir = path.join(blogDir, d.name);
        const src = await readFile(path.join(dir, 'page.tsx'), 'utf8').catch(() => '');
        const coLocatedOgImage =
          (await exists(path.join(dir, 'opengraph-image.tsx'))) ||
          (await exists(path.join(dir, 'opengraph-image.png'))) ||
          (await exists(path.join(dir, 'opengraph-image.jpg')));
        const audit = auditPageSource(src, { coLocatedOgImage });
        const p = `/blog/${d.name}`;
        return { ...audit, slug: d.name, path: p, inSitemap: sitemap.has(p) };
      }),
    );
    posts.sort((a, b) => (Date.parse(b.updated ?? '') || 0) - (Date.parse(a.updated ?? '') || 0));
  } catch (err) {
    console.error('[ADMIN] content: blog sources not readable:', err instanceof Error ? err.message : err);
    posts = null;
  }

  let comparePages: number | null = null;
  try {
    const entries = await readdir(path.join(MARKETING_DIR, 'compare'), { withFileTypes: true });
    comparePages = entries.filter((e) => e.isDirectory() && !e.name.startsWith('[')).length;
  } catch {
    comparePages = MARKETING_ROUTES.filter((r) => r.path.startsWith('/compare/')).length || null;
  }

  return { posts, comparePages, vsPages: PSEO_COMPETITORS.length, sitemapPaths: MARKETING_ROUTES.length + PSEO_COMPETITORS.length };
}
