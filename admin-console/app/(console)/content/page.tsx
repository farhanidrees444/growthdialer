import type { Metadata } from 'next';
import { requireSession } from '@/lib/auth/session';
import { requestNow } from '@/lib/now';
import { blogAudits, contentCounts, REPO_SNAPSHOT_AT } from '@/lib/data/repo';
import { relativeTime } from '@/lib/logic/snooze';
import { dateTime, num, shortDate } from '@/lib/logic/format';
import { cn } from '@/lib/cn';
import { Badge, Empty, PageHeader, Panel, Stat, Table, td, th, tr } from '@/components/ui';

export const metadata: Metadata = { title: 'Content' };

const SITE = 'https://growthdialer.com';
const STALE_DAYS = 120;

export default async function ContentPage() {
  await requireSession();
  const now = await requestNow();
  const posts = blogAudits();
  const counts = contentCounts();
  const withIssues = posts?.filter((p) => p.issues.length > 0).length ?? null;
  const stale = posts?.filter((p) => !p.updated || now - Date.parse(p.updated) > STALE_DAYS * 86_400_000).length ?? null;
  const avgWords = posts && posts.length ? Math.round(posts.reduce((a, p) => a + p.words, 0) / posts.length) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Grow"
        title="Content"
        description={`SEO checks on the blog, read from the product repo when this console was built (${dateTime(REPO_SNAPSHOT_AT)}). Redeploy the console to refresh.`}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Blog posts" value={num(posts?.length)} hint={avgWords ? `~${num(avgWords)} words each` : undefined} />
        <Stat label="Posts with issues" value={num(withIssues)} tone={withIssues ? 'warn' : withIssues === 0 ? 'ok' : undefined} hint="missing meta, thin, not in sitemap" />
        <Stat label={`Not updated in ${STALE_DAYS}d`} value={num(stale)} tone={stale ? 'warn' : stale === 0 ? 'ok' : undefined} hint="refresh dates and facts" />
        <Stat label="Comparison pages" value={num(counts.comparePages)} hint={`${num(counts.competitorPages)} competitor entries · ${num(counts.sitemapPaths)} sitemap paths`} />
      </div>

      <Panel title="Blog posts" description="Newest first. Word count is approximate (reader-visible text in the page source).">
        {!posts ? (
          <Empty title="Repo sources not available at build time">
            The console build reads ../app/(marketing)/blog. On Vercel, keep “Include files outside the root directory” enabled.
          </Empty>
        ) : posts.length === 0 ? (
          <Empty title="No blog posts" />
        ) : (
          <Table>
            <thead>
              <tr>
                <th className={th}>Post</th>
                <th className={th}>Updated</th>
                <th className={cn(th, 'text-right')}>Words</th>
                <th className={th}>Checks</th>
              </tr>
            </thead>
            <tbody>
              {posts.map((p) => (
                <tr key={p.slug} className={tr}>
                  <td className={cn(td, 'max-w-[28rem]')}>
                    <a href={`${SITE}${p.path}`} target="_blank" rel="noreferrer noopener" className="block truncate hover:underline">
                      {p.title ?? p.slug}
                    </a>
                    <span className="font-mono text-[11px] text-subtle">{p.path}</span>
                  </td>
                  <td className={cn(td, 'whitespace-nowrap text-muted')}>
                    {shortDate(p.updated)}
                    {p.updated && <span className="block text-[11px] text-subtle">{relativeTime(Date.parse(p.updated), now)}</span>}
                  </td>
                  <td className={cn(td, 'text-right tnum')}>{num(p.words)}</td>
                  <td className={td}>
                    {p.issues.length === 0 ? (
                      <Badge tone="ok">all good</Badge>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {p.issues.map((i) => (
                          <Badge key={i} tone="warn">
                            {i}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>
    </div>
  );
}
