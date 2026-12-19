import { CheckCircle2, FileText, Newspaper, Scale, Map as MapIcon, XCircle } from 'lucide-react';
import { SectionCard } from '@/components/ui/section-card';
import { StatTile } from '@/components/ui/stat-tile';
import { StatusBadge } from '@/components/ui/status-badge';
import { AdminPage, EmptyState, td, th } from '@/components/admin/ui';
import { requireAdminPage } from '@/lib/admin/guard';
import { loadContent } from '@/lib/admin/content-load';
import { contentIssues } from '@/lib/admin/content';
import { num, shortDate } from '@/lib/admin/format';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Content' };

const SITE = 'https://growthdialer.com';

function Check({ ok, label }: { ok: boolean; label: string }) {
  return ok ? (
    <CheckCircle2 className="h-4 w-4 text-gd-success" aria-label={`${label}: yes`} />
  ) : (
    <XCircle className="h-4 w-4 text-gd-danger" aria-label={`${label}: missing`} />
  );
}

export default async function ContentPage() {
  await requireAdminPage();
  const data = await loadContent();
  const posts = data.posts ?? [];
  const words = posts.reduce((a, p) => a + p.words, 0);
  const withIssues = posts.filter((p) => contentIssues(p).length > 0).length;

  return (
    <AdminPage
      title="Content"
      icon={Newspaper}
      description="Blog posts and comparison pages in the repo, with basic SEO checks read from each page's source."
      wide
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Blog posts" value={data.posts ? num(posts.length) : '—'} icon={FileText} hint={data.posts ? `${num(words)} words total` : 'sources not readable'} />
        <StatTile
          label="Posts with issues"
          value={data.posts ? num(withIssues) : '—'}
          icon={XCircle}
          hint="missing canonical, og:image, date or < 600 words"
          className={cn(withIssues > 0 && 'border-gd-warn/40')}
        />
        <StatTile label="Compare pages" value={num(data.comparePages)} icon={Scale} hint={`+ ${data.vsPages} programmatic /vs pages`} />
        <StatTile label="Sitemap URLs" value={num(data.sitemapPaths)} icon={MapIcon} hint="marketing routes + /vs pages" />
      </div>

      <SectionCard title="Blog posts" icon={FileText} description="From app/(marketing)/blog/*/page.tsx, newest update first. Word counts are approximate (text in the page source)." flush>
        {!data.posts ? (
          <div className="p-4">
            <EmptyState title="Page sources are not in this deployment">
              The Content section reads the blog page files at runtime. They are traced into the build by{' '}
              <code>outputFileTracingIncludes</code> in next.config.ts; redeploy if this persists.
            </EmptyState>
          </div>
        ) : posts.length === 0 ? (
          <p className="px-4 py-4 text-[13px] text-gd-fg-subtle">No blog posts yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px]">
              <thead className="border-b border-gd-line">
                <tr>
                  <th className={th}>Post</th>
                  <th className={th}>Updated</th>
                  <th className={cn(th, 'text-right')}>Words</th>
                  <th className={cn(th, 'text-center')}>Canonical</th>
                  <th className={cn(th, 'text-center')}>og:image</th>
                  <th className={cn(th, 'text-center')}>Description</th>
                  <th className={cn(th, 'text-center')}>Sitemap</th>
                  <th className={th}>Issues</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gd-line">
                {posts.map((p) => {
                  const issues = contentIssues(p);
                  if (!p.inSitemap) issues.push('not in sitemap');
                  return (
                    <tr key={p.slug} className="hover:bg-gd-hover">
                      <td className={td}>
                        <a href={`${SITE}${p.path}`} target="_blank" rel="noreferrer" className="font-medium text-gd-fg hover:underline">
                          {p.title ?? p.slug}
                        </a>
                        <p className="font-mono text-[11px] text-gd-fg-subtle">{p.path}</p>
                      </td>
                      <td className={cn(td, 'whitespace-nowrap')}>{shortDate(p.updated)}</td>
                      <td className={cn(td, 'text-right tabular-nums')}>{num(p.words)}</td>
                      <td className={td}>
                        <span className="flex justify-center"><Check ok={p.hasCanonical} label="Canonical" /></span>
                      </td>
                      <td className={td}>
                        <span className="flex justify-center"><Check ok={p.hasOgImage} label="og:image" /></span>
                      </td>
                      <td className={td}>
                        <span className="flex justify-center"><Check ok={p.hasDescription} label="Description" /></span>
                      </td>
                      <td className={td}>
                        <span className="flex justify-center"><Check ok={p.inSitemap} label="In sitemap" /></span>
                      </td>
                      <td className={td}>
                        {issues.length === 0 ? (
                          <StatusBadge tone="success">ok</StatusBadge>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {issues.map((i) => (
                              <StatusBadge key={i} tone="warn">
                                {i}
                              </StatusBadge>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </AdminPage>
  );
}
