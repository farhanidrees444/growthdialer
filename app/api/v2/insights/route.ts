import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import { MIN_RECORDING_SECONDS, callResult, contactLabel, mergeLegs, type CallRowLite } from '@/lib/v2/call-view';
import { buildInsights, daysToRead } from '@/lib/v2/insights';

interface Row extends CallRowLite { recording_url: string | null; recording_supabase_path: string | null }
const PERIODS = new Set([1, 7, 30, 90]);
const CHUNK = 1000;
const MAX = 10_000;

/** One reader per request: building a date formatter for every call is slow. */
function localReader(tz: string | null) {
  const options = { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' } as const;
  let format: Intl.DateTimeFormat;
  try { format = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: tz ?? 'UTC' }); } catch { format = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }); }
  return (iso: string) => {
    const p: Record<string, string> = {};
    for (const part of format.formatToParts(new Date(iso))) p[part.type] = part.value;
    return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) % 24 };
  };
}

/** How long the receptionist talked. Its calls are not answered by a person, so the length comes from when the call began and ended. */
function deskSeconds(d: { duration_seconds?: unknown; started_at?: unknown; created_at?: unknown; ended_at?: unknown }): number {
  if (typeof d.duration_seconds === 'number' && d.duration_seconds > 0) return d.duration_seconds;
  const from = new Date(String(d.started_at ?? d.created_at)).getTime(), to = new Date(String(d.ended_at ?? '')).getTime();
  return Number.isFinite(from) && Number.isFinite(to) && to > from ? Math.min(1800, Math.round((to - from) / 1000)) : 0;
}

/** Home and Reports: every number for one period, and the same period before it. */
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

  // One day more than needed, so the first local day is whole in every time zone.
  const since = new Date(now.getTime() - (daysToRead(days) + 1) * 86_400_000).toISOString();
  const rows: Row[] = [];
  for (let from = 0; from < MAX; from += CHUNK) {
    const { data, error } = await supabase
      .from('calls')
      .select(`id, direction, status, disposition, answered_at, duration_seconds, from_number, to_number, created_at, started_at, lead_id,
        recording_url, recording_supabase_path, leads:lead_id (name, company, source)`)
      .eq('user_id', user.id).gte('created_at', since)
      .order('created_at', { ascending: false })
      .range(from, from + CHUNK - 1);
    if (error) {
      console.error('[v2/insights] calls failed:', error.message);
      return NextResponse.json({ error: 'Could not load your numbers' }, { status: 500 });
    }
    rows.push(...((data ?? []) as unknown as Row[]));
    if ((data ?? []).length < CHUNK) break;
  }
  const calls = mergeLegs(rows);
  const insights = buildInsights(calls.map((r) => ({
    direction: r.direction === 'inbound' ? 'incoming' as const : 'outgoing' as const,
    result: callResult(r), disposition: r.disposition, seconds: r.duration_seconds ?? 0,
    at: r.started_at ?? r.created_at, from: r.from_number, to: r.to_number, list: (r.leads as { source?: string | null } | null)?.source ?? null,
  })), { days, toLocal, now });

  // Calls the receptionist answered. The page still works without them.
  const { data: desk, error: deskErr } = await supabase
    .from('calls').select('id, duration_seconds, created_at, started_at, ended_at')
    .eq('user_id', user.id).gte('created_at', since).like('transcript', 'Receptionist:%').limit(1000);
  if (deskErr) console.warn('[v2/insights] receptionist skipped:', deskErr.message);
  const taken = new Set((desk ?? []).map((d) => d.id as string));
  const first = insights.report.byDay[0]?.day ?? '';
  const deskNow = (desk ?? []).filter((d) => toLocal(d.created_at as string).day >= first);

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
