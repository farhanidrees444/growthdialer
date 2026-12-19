/**
 * Server-only storage and runner for the AI Team.
 *
 * Tables (migration 20261220000000_admin_agents.sql): admin_agent_runs,
 * admin_agent_findings, admin_agent_messages. Everything fails soft: when
 * the tables are missing the pages compute findings live (preview) and say
 * which migration to run, and the runner reports instead of throwing.
 */
import 'server-only';
import { cache } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { adminDb, isMissingRelation, readTable, type TableResult } from '@/lib/data/db';
import { forget, memo } from '@/lib/data/soft';
import { buildAgentSnapshot } from '@/lib/data/agent-snapshot';
import { SITE_DOCTOR_KINDS } from '@/lib/logic/site-doctor';
import { LLM_MAX_PER_RUN, polishDraft } from '@/lib/data/agent-llm';
import {
  AGENT_IDS,
  RUN_ORDER,
  clampConfidence,
  mergeOp,
  staleFindingIds,
  type AgentId,
  type FindingDraft,
  type FindingRow,
} from '@/lib/logic/agents';
import { agentSourcesOk, runAllRules, type AgentSnapshot } from '@/lib/logic/agent-rules';

export const AGENTS_MIGRATION = '20261220000000_admin_agents.sql';

const FINDING_COLS =
  'id, agent, kind, category, title, details_md, draft_md, draft_by, proposal, evidence, confidence, needs_you, subject_ref, status, snoozed_until, dedupe_key, created_at, updated_at, decided_at';

export interface RunRow {
  id: string;
  agent: AgentId;
  trigger: string;
  started_at: string;
  finished_at: string | null;
  status: 'running' | 'ok' | 'error';
  findings_count: number;
  error: string | null;
}

export interface MessageRow {
  id: string;
  finding_id: string;
  author: 'founder' | 'agent';
  body: string;
  created_at: string;
}

// ─── Reads ─────────────────────────────────────────────────────────────

/** Open findings (new / snoozed / approved) plus the last 14 days of closed ones. */
export const listFindings = cache(
  (agent?: AgentId): Promise<TableResult<FindingRow>> =>
    readTable<FindingRow>('admin_agent_findings', (db) => {
      const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
      let q = db
        .from('admin_agent_findings')
        .select(FINDING_COLS)
        .or(`status.in.(new,snoozed,approved),updated_at.gte.${since}`)
        .order('updated_at', { ascending: false })
        .limit(1000);
      if (agent) q = q.eq('agent', agent);
      return q;
    }),
);

export const getFinding = cache(
  (id: string): Promise<TableResult<FindingRow>> =>
    readTable<FindingRow>('admin_agent_findings', (db) => db.from('admin_agent_findings').select(FINDING_COLS).eq('id', id).limit(1)),
);

export const listMessages = cache(
  (findingId: string): Promise<TableResult<MessageRow>> =>
    readTable<MessageRow>('admin_agent_messages', (db) =>
      db.from('admin_agent_messages').select('id, finding_id, author, body, created_at').eq('finding_id', findingId).order('created_at').limit(200),
    ),
);

/** Runs of the last `days` days (all agents, or one). */
export const listRuns = cache(
  (agent?: AgentId, days = 14): Promise<TableResult<RunRow>> =>
    readTable<RunRow>('admin_agent_runs', (db) => {
      let q = db
        .from('admin_agent_runs')
        .select('id, agent, trigger, started_at, finished_at, status, findings_count, error')
        .gte('started_at', new Date(Date.now() - (days + 1) * 86_400_000).toISOString())
        .order('started_at', { ascending: false })
        .limit(500);
      if (agent) q = q.eq('agent', agent);
      return q;
    }),
);

/** Waiting count for the pills and nav badge (warm for 30 s). */
export const countWaiting = cache(
  (): Promise<number | null> =>
    memo('agents:waiting', 30_000, async () => {
      const res = await readTable<{ id: string; status: string; snoozed_until: string | null }>('admin_agent_findings', (db) =>
        db.from('admin_agent_findings').select('id, status, snoozed_until').in('status', ['new', 'snoozed']).limit(2000),
      );
      if (!res.ok) return null;
      const now = Date.now();
      return res.rows.filter((r) => r.status === 'new' || !r.snoozed_until || Date.parse(r.snoozed_until) <= now).length;
    }),
);

/** The product snapshot the rules read, warm for a minute (Jake's pipeline, previews). */
export const getAgentSnapshot = cache((): Promise<AgentSnapshot> => memo('agents:snapshot', 60_000, () => buildAgentSnapshot()));

/**
 * Live preview when the tables are missing: the same rules over the current
 * data, as unsaved rows (status new). Decisions need the migration.
 */
export const previewFindings = cache(async (): Promise<FindingRow[]> => {
  const snap = await getAgentSnapshot();
  const all = runAllRules(snap);
  const at = new Date(snap.now).toISOString();
  return RUN_ORDER.flatMap((agent) => all[agent].map((d) => draftToRow(d, `preview:${d.dedupeKey}`, at)));
});

export function draftToRow(d: FindingDraft, id: string, at: string): FindingRow {
  return {
    id,
    agent: d.agent,
    kind: d.kind,
    category: d.category,
    title: d.title,
    details_md: d.detailsMd,
    draft_md: d.draftMd ?? null,
    draft_by: d.draftMd ? 'rules' : null,
    proposal: d.proposal,
    evidence: d.evidence,
    confidence: clampConfidence(d.confidence),
    needs_you: d.needsYou,
    subject_ref: d.subjectRef ?? null,
    status: 'new',
    snoozed_until: null,
    dedupe_key: d.dedupeKey,
    created_at: at,
    updated_at: at,
    decided_at: null,
  };
}

// ─── Runner ────────────────────────────────────────────────────────────

export interface AgentRunResult {
  agent: AgentId;
  status: 'ok' | 'error';
  findings: number;
  inserted: number;
  updated: number;
  closed: number;
  error?: string;
}

export type RunAllResult =
  | { ok: true; stored: true; results: AgentRunResult[]; llmPolished: number }
  | { ok: false; reason: 'no_db' | 'missing_table' | 'error'; message: string; results: AgentRunResult[] };

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n) : s);

async function storeAgent(
  db: SupabaseClient,
  agent: AgentId,
  drafts: FindingDraft[],
  snap: AgentSnapshot,
  trigger: 'manual' | 'cron',
  llmBudget: { left: number; used: number },
): Promise<AgentRunResult> {
  const startedAt = new Date().toISOString();
  const runIns = await db.from('admin_agent_runs').insert({ agent, trigger, started_at: startedAt, status: 'running' }).select('id').single();
  if (runIns.error) throw runIns.error;
  const runId = (runIns.data as { id: string }).id;
  const result: AgentRunResult = { agent, status: 'ok', findings: drafts.length, inserted: 0, updated: 0, closed: 0 };

  try {
    const keys = drafts.map((d) => cut(d.dedupeKey, 300));
    const existingRes = await db.from('admin_agent_findings').select('id, agent, kind, dedupe_key, status, snoozed_until, draft_by').eq('agent', agent).limit(5000);
    if (existingRes.error) throw existingRes.error;
    const existing = (existingRes.data ?? []) as Pick<FindingRow, 'id' | 'agent' | 'kind' | 'dedupe_key' | 'status' | 'snoozed_until' | 'draft_by'>[];
    const byKey = new Map(existing.map((r) => [r.dedupe_key, r]));
    const at = new Date(snap.now).toISOString();

    for (const d of drafts) {
      const key = cut(d.dedupeKey, 300);
      const prev = byKey.get(key);
      const op = mergeOp(prev);
      if (op.op === 'skip') continue;

      let draft = d.draftMd ?? null;
      let draftBy: 'rules' | 'llm' | null = draft ? 'rules' : null;
      // Polish only new drafts (keeps cost and data sent to a minimum).
      if (op.op === 'insert' && draft && llmBudget.left > 0) {
        llmBudget.left--;
        const polished = await polishDraft(d);
        if (polished) {
          draft = polished;
          draftBy = 'llm';
          llmBudget.used++;
        }
      }
      const content = {
        kind: cut(d.kind, 80),
        category: d.category,
        title: cut(d.title, 300),
        details_md: cut(d.detailsMd, 20000),
        proposal: cut(d.proposal, 500),
        evidence: d.evidence,
        confidence: clampConfidence(d.confidence),
        needs_you: d.needsYou,
        subject_ref: d.subjectRef ? cut(d.subjectRef, 500) : null,
        updated_at: at,
      };
      if (op.op === 'insert') {
        const { error } = await db.from('admin_agent_findings').insert({
          ...content,
          agent,
          dedupe_key: key,
          draft_md: draft ? cut(draft, 10000) : null,
          draft_by: draftBy,
          status: 'new',
          created_at: at,
        });
        // A concurrent run inserted the same key first: not an error.
        if (error && error.code !== '23505') throw error;
        if (!error) result.inserted++;
      } else {
        // Refresh the rule draft; an LLM draft is kept instead of being replaced by the rule text each day.
        const patch: Record<string, unknown> = { ...content };
        if (prev!.draft_by !== 'llm') {
          patch.draft_md = draft ? cut(draft, 10000) : null;
          patch.draft_by = draftBy;
        }
        const { error } = await db.from('admin_agent_findings').update(patch).eq('id', prev!.id);
        if (error) throw error;
        result.updated++;
      }
    }

    // Close what went away, but only when every source was read.
    if (agentSourcesOk(agent, snap)) {
      // Site-doctor findings stay open between crawls; only a crawl can close them.
      const keep = new Set(keys);
      if (!snap.pages) for (const r of existing) if (SITE_DOCTOR_KINDS.includes(r.kind)) keep.add(r.dedupe_key);
      const stale = staleFindingIds(existing, agent, keep);
      if (stale.length) {
        const { error } = await db
          .from('admin_agent_findings')
          .update({ status: 'done', decided_at: at, updated_at: at, snoozed_until: null })
          .in('id', stale);
        if (error) throw error;
        await db.from('admin_agent_messages').insert(
          stale.map((id) => ({ finding_id: id, author: 'agent', body: `No longer detected on ${at.slice(0, 10)}. Closed automatically.` })),
        );
        result.closed = stale.length;
      }
    }

    await db
      .from('admin_agent_runs')
      .update({ status: 'ok', finished_at: new Date().toISOString(), findings_count: drafts.length })
      .eq('id', runId);
  } catch (err) {
    const message = err instanceof Error ? err.message : typeof err === 'object' && err && 'message' in err ? String((err as { message: unknown }).message) : 'unknown error';
    console.error(`[CONSOLE] agent ${agent} run failed:`, message);
    result.status = 'error';
    result.error = cut(message, 500);
    await db.from('admin_agent_runs').update({ status: 'error', finished_at: new Date().toISOString(), error: cut(message, 2000) }).eq('id', runId);
  }
  return result;
}

/** Run the given agents (default: all, Mark last) and store their findings. */
export async function runAgents(opts: { agents?: AgentId[]; trigger: 'manual' | 'cron'; crawl?: boolean }): Promise<RunAllResult> {
  const db = adminDb();
  if (!db) return { ok: false, reason: 'no_db', message: 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set.', results: [] };

  const probe = await db.from('admin_agent_runs').select('id').limit(1);
  if (probe.error) {
    const missing = isMissingRelation(probe.error);
    return {
      ok: false,
      reason: missing ? 'missing_table' : 'error',
      message: missing ? `Run migration ${AGENTS_MIGRATION} in Supabase first.` : 'Could not read the agent tables. Check the server log for [CONSOLE].',
      results: [],
    };
  }

  forget('agents:');
  const snap = await buildAgentSnapshot(Date.now(), { crawl: opts.crawl ?? opts.trigger === 'manual' });
  const all = runAllRules(snap);
  const wanted = new Set(opts.agents?.length ? opts.agents : AGENT_IDS);
  const budget = { left: LLM_MAX_PER_RUN, used: 0 };
  const results: AgentRunResult[] = [];
  for (const agent of RUN_ORDER) {
    if (!wanted.has(agent)) continue;
    try {
      results.push(await storeAgent(db, agent, all[agent], snap, opts.trigger, budget));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'run could not start';
      console.error(`[CONSOLE] agent ${agent} could not start:`, message);
      results.push({ agent, status: 'error', findings: all[agent].length, inserted: 0, updated: 0, closed: 0, error: cut(message, 500) });
    }
  }
  forget('agents:');
  return { ok: true, stored: true, results, llmPolished: budget.used };
}

// ─── Page data ─────────────────────────────────────────────────────────

export interface TeamData {
  /** False in preview mode (tables missing): findings are computed live and cannot be decided. */
  stored: boolean;
  /** Why the data is a preview / unavailable. */
  notice: string | null;
  findings: FindingRow[];
  runs: RunRow[];
}

/** Findings + runs for the AI Team pages, or a live preview when the tables are missing. */
export async function loadTeam(agent?: AgentId): Promise<TeamData> {
  const [findings, runs] = await Promise.all([listFindings(agent), listRuns(agent, 14)]);
  if (findings.ok) return { stored: true, notice: null, findings: findings.rows, runs: runs.ok ? runs.rows : [] };
  if (findings.reason === 'missing_table') {
    const preview = await previewFindings();
    return {
      stored: false,
      notice: `Live preview: run migration ${AGENTS_MIGRATION} in Supabase to store findings, run history and your decisions.`,
      findings: agent ? preview.filter((f) => f.agent === agent) : preview,
      runs: [],
    };
  }
  return { stored: false, notice: findings.message, findings: [], runs: [] };
}
