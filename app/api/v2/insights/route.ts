import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import { MIN_RECORDING_SECONDS, callResult, contactLabel, mergeLegs, type CallRowLite } from '@/lib/v2/call-view';
import { buildInsights, daysToRead } from '@/lib/v2/insights';
import { localReader } from '@/lib/v2/local-reader';
import { scopeOf, withinTime } from '@/lib/v2/team-server';

interface Row extends CallRowLite { user_id: string; recording_url: string | null; recording_supabase_path: string | null }
const PERIODS = new Set([1, 7, 30, 90]);
const CHUNK = 1000;
const MAX = 10_000;

/** How long the receptionist talked. Its calls are not answered by a person, so the length comes from when the call began and ended. */
function deskSeconds(d: { duration_seconds?: unknown; started_at?: unknown; created_at?: unknown; ended_at?: unknown }): number {
  if (typeof d.duration_seconds === 'number' && d.duration_seconds > 0) return d.duration_seconds;
  const from = new Date(String(d.started_at ?? d.created_at)).getTime(), to = new Date(String(d.ended_at ?? '')).getTime();
  return Number.isFinite(from) && Number.isFinite(to) && to > from ? Math.min(1800, Math.round((to - from) / 1000)) : 0;
}

/** Home and Reports: every number for one period, and the same period before it. An owner or manager can ask for a colleague or for `team`. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const access = await requireWorkspaceFromRequest(request, supabase, user.id);
  if (isWorkspaceError(access)) return access;

  const params = new URL(request.url).searchParams;
  const asked = Number(params.get('days') ?? 1);
  const days = PERIODS.has(asked) ? asked : 1;
  const now = new Date();
  const toLocal = localReader(params.get('tz'));
  const scope = await scopeOf(supabase, user.id, params.get('person'));
  if (scope === 'denied') return NextResponse.json({ error: 'You cannot see this person.' }, { status: 403 });
  const db = scope?.db ?? supabase;
  const ids = scope ? [...new Set(scope.people.map((p) => p.userId!))] : [user.id];

  // One day more than needed, so the first local day is whole in every time zone.
  const since = new Date(now.getTime() - (daysToRead(days) + 1) * 86_400_000).toISOString();
  const rows: Row[] = [];
  for (let from = 0; from < MAX; from += CHUNK) {
    const { data, error } = await db
      .from('calls')
      .select(`id, user_id, direction, status, disposition, answered_at, duration_seconds, from_number, to_number, created_at, started_at, lead_id,
        recording_url, recording_supabase_path, leads:lead_id (name, company, source)`)
      .in('user_id', ids).gte('created_at', since)
      .order('created_at', { ascending: false })
      .range(from, from + CHUNK - 1);
    if (error) {
      console.error('[v2/insights] calls failed:', error.message);
      return NextResponse.json({ error: 'Could not load your numbers' }, { status: 500 });
    }
    rows.push(...((data ?? []) as unknown as Row[]));
    if ((data ?? []).length < CHUNK) break;
  }
  const seen = scope ? withinTime(rows, scope.people) : rows;
  // Two colleagues can call the same person at the same time, so the parts of a call are joined for each of them apart.
  const calls = ids.length === 1 ? mergeLegs(seen) : ids.flatMap((id) => mergeLegs(seen.filter((r) => r.user_id === id))).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const insights = buildInsights(calls.map((r) => ({
    direction: r.direction === 'inbound' ? 'incoming' as const : 'outgoing' as const,
    result: callResult(r), disposition: r.disposition, seconds: r.duration_seconds ?? 0,
    at: r.started_at ?? r.created_at, from: r.from_number, to: r.to_number, list: (r.leads as { source?: string | null } | null)?.source ?? null,
  })), { days, toLocal, now });

  // Calls the receptionist answered. The page still works without them.
  const { data: deskRows, error: deskErr } = await db
    .from('calls').select('id, user_id, duration_seconds, created_at, started_at, ended_at')
    .in('user_id', ids).gte('created_at', since).like('transcript', 'Receptionist:%').limit(1000);
  const deskAll = (deskRows ?? []) as Array<{ id: string; user_id: string; created_at: string; duration_seconds: number | null; started_at: string | null; ended_at: string | null }>;
  const desk = scope ? withinTime(deskAll, scope.people) : deskAll;
  if (deskErr) console.warn('[v2/insights] receptionist skipped:', deskErr.message);
  const taken = new Set(desk.map((d) => d.id));
  const first = insights.report.byDay[0]?.day ?? '';
  const deskNow = desk.filter((d) => toLocal(d.created_at).day >= first);

  const latest = calls.slice(0, 8).map((r) => {
    const result = callResult(r);
    return {
      id: r.id, contact: contactLabel(r), company: r.leads?.company ?? null,
      number: (r.direction === 'inbound' ? r.from_number : r.to_number) ?? null,
      direction: r.direction === 'inbound' ? 'incoming' : 'outgoing', result, disposition: r.disposition,
      seconds: r.duration_seconds ?? 0, at: r.started_at ?? r.created_at, message: taken.has(r.id),
      recorded: Boolean(r.recording_url || r.recording_supabase_path) && (result === 'voicemail' || (r.duration_seconds ?? 0) > MIN_RECORDING_SECONDS),
    };
  });
  return NextResponse.json({
    ...insights, latest, capped: rows.length >= MAX,
    desk: { calls: deskNow.length, seconds: deskNow.reduce((s, d) => s + deskSeconds(d), 0) },
  });
}
