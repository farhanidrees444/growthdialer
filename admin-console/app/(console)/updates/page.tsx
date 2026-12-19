import type { Metadata } from 'next';
import { ExternalLink, GitBranch } from 'lucide-react';
import { requireSession } from '@/lib/auth/session';
import { requestNow } from '@/lib/now';
import { getDeployments } from '@/lib/data/vercel';
import { features, FEATURE_STATUS_LABEL, REPO_SNAPSHOT_AT, type FeatureStatus } from '@/lib/data/repo';
import { relativeTime } from '@/lib/logic/snooze';
import { dateTime } from '@/lib/logic/format';
import { cn } from '@/lib/cn';
import { Badge, Dot, Empty, PageHeader, Panel, Stat, type Tone } from '@/components/ui';
import { DEPLOY_LABEL, DEPLOY_TONE } from '@/components/shell/strips';

export const metadata: Metadata = { title: 'Product updates' };

const STATUS_ORDER: FeatureStatus[] = ['live', 'beta', 'dev', 'roadmap'];
const STATUS_TONE: Record<FeatureStatus, Tone> = { live: 'ok', beta: 'accent', dev: 'warn', roadmap: 'neutral' };

export default async function UpdatesPage() {
  await requireSession();
  const now = await requestNow();
  const deploys = await getDeployments(40);
  const board = features();
  const rows = deploys.ok ? deploys.rows : [];
  const prod = rows.filter((d) => d.target === 'production');
  const last7 = prod.filter((d) => d.state === 'READY' && now - d.createdAt < 7 * 86_400_000).length;
  const failed = rows.filter((d) => d.state === 'ERROR' && now - d.createdAt < 7 * 86_400_000).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Run"
        title="Product updates"
        description="What shipped to the product and what is on the board. Deployments are live; the feature board is read from the repo at console build time."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Production"
          tone={prod[0] ? DEPLOY_TONE[prod[0].state] : undefined}
          value={prod[0] ? DEPLOY_LABEL[prod[0].state] : '—'}
          hint={prod[0] ? relativeTime(prod[0].createdAt, now) : deploys.ok ? 'no production deploys' : 'not connected'}
        />
        <Stat label="Shipped to production (7d)" value={deploys.ok ? String(last7) : '—'} hint="ready deployments" />
        <Stat label="Failed builds (7d)" value={deploys.ok ? String(failed) : '—'} tone={failed > 0 ? 'bad' : deploys.ok ? 'ok' : undefined} />
        <Stat label="Live features" value={board ? String(board.filter((f) => f.status === 'live').length) : '—'} hint={board ? `${board.length} on the board` : 'repo not read'} />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel title="Deployments" description="Newest first, production and preview." bodyClassName="p-0">
          {!deploys.ok ? (
            <div className="p-4">
              <Empty title={deploys.reason === 'not_configured' ? 'Deploy feed not connected' : 'Deploy feed unavailable'}>
                {deploys.reason === 'not_configured'
                  ? 'Add VERCEL_API_TOKEN (read-only token) and VERCEL_PROJECT_ID of the product project (plus VERCEL_TEAM_ID for a team) to the console project.'
                  : 'The hosting API did not answer. Try again shortly.'}
              </Empty>
            </div>
          ) : rows.length === 0 ? (
            <div className="p-4">
              <Empty title="No deployments yet" />
            </div>
          ) : (
            <ol className="divide-y divide-line">
              {rows.map((d) => (
                <li key={d.id} className="flex items-start gap-3 px-4 py-3">
                  <Dot tone={DEPLOY_TONE[d.state]} className={cn('mt-2', d.state === 'BUILDING' && 'animate-pulse')} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] text-fg">{d.message ?? 'No commit message'}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11.5px] text-subtle">
                      <Badge tone={d.target === 'production' ? 'accent' : 'neutral'}>{d.target}</Badge>
                      <span className={d.state === 'ERROR' ? 'text-bad' : undefined}>{DEPLOY_LABEL[d.state]}</span>
                      <span title={dateTime(d.createdAt)}>{relativeTime(d.createdAt, now)}</span>
                      {d.ref && (
                        <span className="inline-flex items-center gap-1">
                          <GitBranch className="h-3 w-3" aria-hidden />
                          {d.ref}
                        </span>
                      )}
                      {d.sha && <span className="font-mono">{d.sha}</span>}
                      {d.author && <span>{d.author}</span>}
                    </p>
                  </div>
                  {d.inspectorUrl && (
                    <a href={d.inspectorUrl} target="_blank" rel="noreferrer noopener" className="shrink-0 rounded-md p-1 text-subtle hover:bg-hover hover:text-fg" aria-label="Open deployment">
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                    </a>
                  )}
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel title="Feature board" description={`From lib/marketing/feature-status.ts · snapshot ${dateTime(REPO_SNAPSHOT_AT)}`}>
          {!board ? (
            <Empty title="Feature board not available">The console build could not read the product repo.</Empty>
          ) : (
            <div className="space-y-5">
              {STATUS_ORDER.map((s) => {
                const items = board.filter((f) => f.status === s);
                if (items.length === 0) return null;
                return (
                  <div key={s}>
                    <p className="mb-2 flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.14em] text-subtle">
                      <Dot tone={STATUS_TONE[s]} /> {FEATURE_STATUS_LABEL[s]} <span className="text-subtle/70">{items.length}</span>
                    </p>
                    <ul className="flex flex-wrap gap-1.5">
                      {items.map((f) => (
                        <li key={f.id}>
                          <Badge tone={STATUS_TONE[s]} className="h-6 px-2.5 text-[12px]">
                            {f.name}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
