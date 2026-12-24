import { NextRequest, NextResponse } from 'next/server';
import { nameSpeakers, summaryText } from '@/lib/v2/ai-text';
import { planOf } from '@/lib/v2/plan-server';
import { isDeskMessage } from '@/lib/v2/receptionist';
import { scopeOf, withinTime } from '@/lib/v2/team-server';
import { createClient } from '@/lib/supabase/server';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import {
  MIN_RECORDING_SECONDS, callResult, contactLabel, mergeLegs, type CallRowLite,
} from '@/lib/v2/call-view';

interface CallRowFull extends CallRowLite {
  user_id: string;
  recording_url: string | null;
  recording_supabase_path: string | null;
  recording_duration_seconds: number | null;
  telnyx_webrtc_leg_id: string | null;
  transcript: string | null;
  ai_summary: unknown;
  notes: string | null;
  handled_at: string | null;
}

const MAX = 3000;

/** Calls page and Inbox: one row per call, newest first. An owner or manager can ask for a colleague's calls, or for `team`. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const access = await requireWorkspaceFromRequest(request, supabase, user.id);
  if (isWorkspaceError(access)) return access;

  const params = new URL(request.url).searchParams;
  const days = Math.min(90, Math.max(1, Number(params.get('days') ?? 14)));
  const since = new Date(Date.now() - days * 86_400_000).toISOString();

  const scope = await scopeOf(supabase, user.id, params.get('person'));
  if (scope === 'denied') return NextResponse.json({ error: 'You cannot see this person.' }, { status: 403 });
  const db = scope?.db ?? supabase;
  const ids = scope ? [...new Set(scope.people.map((p) => p.userId!))] : [user.id];

  // The database hands out 1,000 rows at a time.
  const data: unknown[] = [];
  for (let from = 0; from < MAX; from += 1000) {
    const { data: rows, error } = await db
      .from('calls')
      .select(`id, user_id, direction, status, disposition, answered_at, duration_seconds,
        from_number, to_number, created_at, started_at, lead_id, notes,
        recording_url, recording_supabase_path, recording_duration_seconds, telnyx_webrtc_leg_id, transcript, ai_summary, handled_at,
        leads:lead_id (name, company, source)`)
      .in('user_id', ids)
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .range(from, from + 999);
    if (error) {
      console.error('[v2/calls] query failed:', error.message);
      return NextResponse.json({ error: 'Could not load your calls' }, { status: 500 });
    }
    data.push(...(rows ?? []));
    if ((rows ?? []).length < 1000) break;
  }

  // Transcripts and summaries are part of the bigger plans. A message the receptionist took is always shown.
  const { limits } = await planOf(supabase, user.id);
  const seen = scope ? withinTime(data as CallRowFull[], scope.people) : (data as CallRowFull[]);
  const merged = ids.length === 1 ? mergeLegs(seen) : ids.flatMap((id) => mergeLegs(seen.filter((r) => r.user_id === id))).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const calls = merged.map((row) => {
    const result = callResult(row);
    const seconds = (result === 'voicemail' ? row.recording_duration_seconds ?? row.duration_seconds : row.duration_seconds) ?? 0;
    // Calls made in the browser are recorded on our user's leg, incoming calls on the caller's.
    const browserLeg = row.telnyx_webrtc_leg_id ?? '';
    const firstSide = row.direction === 'inbound' ? (result === 'connected' ? 'them' : null)
      : browserLeg && !browserLeg.startsWith('v3:') ? 'you' : null;
    return {
      id: row.id,
      ...(row.user_id === user.id ? {} : { by: scope?.people.find((p) => p.userId === row.user_id)?.name ?? 'A colleague' }),
      contact: contactLabel(row),
      company: row.leads?.company ?? null,
      number: (row.direction === 'inbound' ? row.from_number : row.to_number) ?? null,
      list: (row.leads as { source?: string | null } | null)?.source ?? null,
      line: (row.direction === 'inbound' ? row.to_number : row.from_number) ?? null,
      direction: row.direction === 'inbound' ? 'incoming' : 'outgoing',
      result,
      disposition: row.disposition,
      seconds,
      at: row.started_at ?? row.created_at,
      hasRecording:
        Boolean(row.recording_url || row.recording_supabase_path)
        && (result === 'voicemail' || seconds > MIN_RECORDING_SECONDS),
      summary: limits.transcripts || isDeskMessage(row.transcript) ? summaryText(row.ai_summary) : null,
      transcript: limits.transcripts || isDeskMessage(row.transcript) ? nameSpeakers(row.transcript, firstSide, contactLabel(row)) : null,
      notes: row.notes,
      handled: Boolean(row.handled_at),
    };
  });

  // `capped` tells the page the oldest calls of a long range may be missing.
  return NextResponse.json({ calls, days, capped: data.length >= MAX, transcriptsLocked: !limits.transcripts });
}
