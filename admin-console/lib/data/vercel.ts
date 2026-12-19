import 'server-only';
import { cache } from 'react';
import { env, readEnv } from '@/lib/env';
import { memo, soft } from '@/lib/data/soft';

/**
 * Product deployments from the hosting API (only when VERCEL_API_TOKEN and
 * VERCEL_PROJECT_ID are set; VERCEL_TEAM_ID when the project is in a team).
 * This is the "product updates" feed: state, commit message, time.
 */
export type DeployState = 'READY' | 'ERROR' | 'BUILDING' | 'QUEUED' | 'INITIALIZING' | 'CANCELED' | 'UNKNOWN';

export interface Deployment {
  id: string;
  url: string | null;
  inspectorUrl: string | null;
  createdAt: number;
  state: DeployState;
  target: 'production' | 'preview';
  message: string | null;
  sha: string | null;
  ref: string | null;
  author: string | null;
}

export type DeploymentsResult =
  | { ok: true; rows: Deployment[] }
  | { ok: false; reason: 'not_configured' | 'error' };

const STATES: DeployState[] = ['READY', 'ERROR', 'BUILDING', 'QUEUED', 'INITIALIZING', 'CANCELED'];

interface RawDeployment {
  uid?: string;
  url?: string;
  inspectorUrl?: string;
  created?: number;
  createdAt?: number;
  state?: string;
  readyState?: string;
  target?: string | null;
  meta?: Record<string, string | undefined>;
}

export function normalizeDeployment(d: RawDeployment): Deployment | null {
  if (!d.uid) return null;
  const raw = String(d.state ?? d.readyState ?? '').toUpperCase();
  const meta = d.meta ?? {};
  const message = meta.githubCommitMessage ?? meta.gitlabCommitMessage ?? meta.bitbucketCommitMessage ?? null;
  return {
    id: d.uid,
    url: d.url ? `https://${d.url}` : null,
    inspectorUrl: d.inspectorUrl ?? null,
    createdAt: Number(d.created ?? d.createdAt ?? 0),
    state: (STATES as string[]).includes(raw) ? (raw as DeployState) : 'UNKNOWN',
    target: d.target === 'production' ? 'production' : 'preview',
    message: message ? message.split('\n')[0].slice(0, 200) : null,
    sha: (meta.githubCommitSha ?? meta.gitlabCommitSha ?? null)?.slice(0, 7) ?? null,
    ref: meta.githubCommitRef ?? meta.gitlabCommitRef ?? null,
    author: meta.githubCommitAuthorName ?? meta.githubCommitAuthorLogin ?? null,
  };
}

async function readDeployments(limit: number, project?: string | null): Promise<DeploymentsResult> {
  const token = env.vercelToken();
  const projectId = project === undefined ? env.vercelProjectId() : project;
  if (!token || !projectId) return { ok: false, reason: 'not_configured' };
  const qs = new URLSearchParams({ projectId, limit: String(limit) });
  const team = env.vercelTeamId();
  if (team) qs.set('teamId', team);
  const json = await soft(async () => {
    const r = await fetch(`https://api.vercel.com/v6/deployments?${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(6_000),
      cache: 'no-store',
    });
    if (!r.ok) {
      console.error('[CONSOLE] deployments failed with status', r.status);
      return null;
    }
    return (await r.json()) as { deployments?: RawDeployment[] };
  }, 6_500);
  if (!json) return { ok: false, reason: 'error' };
  const rows = (json.deployments ?? []).map(normalizeDeployment).filter((d): d is Deployment => d != null);
  return { ok: true, rows };
}

export const getDeployments = cache(
  (limit = 30): Promise<DeploymentsResult> => memo(`deploys:${limit}`, 30_000, () => readDeployments(limit), (r) => r.ok || r.reason === 'not_configured'),
);

/**
 * Latest deploys of the product's other projects for the status strip
 * (VERCEL_API_PROJECT_ID, VERCEL_DOCS_PROJECT_ID; same token and team).
 * Projects that are not configured are left out.
 */
export const getSideProjectDeploys = cache(
  (): Promise<{ label: string; result: DeploymentsResult }[]> =>
    memo('deploys:side', 30_000, async () => {
      const side = [
        { label: 'API', id: readEnv('VERCEL_API_PROJECT_ID') },
        { label: 'Docs', id: readEnv('VERCEL_DOCS_PROJECT_ID') },
      ].filter((p): p is { label: string; id: string } => Boolean(p.id));
      return Promise.all(side.map(async (p) => ({ label: p.label, result: await readDeployments(5, p.id) })));
    }),
);

/**
 * Names of the product's production env vars (keys only: values are never
 * requested or decrypted). Lets Management show the product env checklist.
 */
async function readProductEnvNames(): Promise<Set<string> | null> {
  const token = env.vercelToken();
  const projectId = env.vercelProjectId();
  if (!token || !projectId) return null;
  const qs = new URLSearchParams();
  const team = env.vercelTeamId();
  if (team) qs.set('teamId', team);
  const json = await soft(async () => {
    const r = await fetch(`https://api.vercel.com/v9/projects/${encodeURIComponent(projectId)}/env?${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(6_000),
      cache: 'no-store',
    });
    if (!r.ok) {
      console.error('[CONSOLE] project env names failed with status', r.status);
      return null;
    }
    return (await r.json()) as { envs?: { key?: string; target?: string[] | string }[] };
  }, 6_500);
  if (!json) return null;
  const names = new Set<string>();
  for (const e of json.envs ?? []) {
    const targets = Array.isArray(e.target) ? e.target : [e.target];
    if (e.key && targets.includes('production')) names.add(e.key);
  }
  return names;
}

export const getProductEnvNames = cache((): Promise<Set<string> | null> => memo('product-env', 60_000, readProductEnvNames));
