import { NextRequest, NextResponse } from 'next/server';
import { nameSpeakers, summaryText } from '@/lib/v2/ai-text';
import { planOf } from '@/lib/v2/plan-server';
import { isDeskMessage } from '@/lib/v2/receptionist';
import { createClient } from '@/lib/supabase/server';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import {
  MIN_RECORDING_SECONDS, callResult, contactLabel, mergeLegs, type CallRowLite,
} from '@/lib/v2/call-view';

interface CallRowFull extends CallRowLite {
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

/** Calls page and Inbox: one row per call, newest first. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const access = await requireWorkspaceFromRequest(request, supabase, user.id);
  if (isWorkspaceError(access)) return access;

  const params = new URL(request.url).searchParams;
  const days = Math.min(90, Math.max(1, Number(params.get('days') ?? 14)));
  const since = new Date(Date.now() - days * 86_400_000).toISOString();

  // The database hands out 1,000 rows at a time.
  const data: unknown[] = [];
  for (let from = 0; from < MAX; from += 1000) {
    const { data: rows, error } = await supabase
      .from('calls')
      .select(`id, direction, status, disposition, answered_at, duration_seconds,
        from_number, to_number, created_at, started_at, lead_id, notes,
        recording_url, recording_supabase_path, recording_duration_seconds, telnyx_webrtc_leg_id, transcript, ai_summary, handled_at,
        leads:lead_id (name, company, source)`)
      .eq('user_id', user.id)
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
  const calls = mergeLegs(data as CallRowFull[]).map((row) => {
    const result = callResult(row);
    const seconds = (result === 'voicemail' ? row.recording_duration_seconds ?? row.duration_seconds : row.duration_seconds) ?? 0;
    // Calls made in the browser are recorded on our user's leg, incoming calls on the caller's.
    const browserLeg = row.telnyx_webrtc_leg_id ?? '';
    const firstSide = row.direction === 'inbound' ? (result === 'connected' ? 'them' : null)
      : browserLeg && !browserLeg.startsWith('v3:') ? 'you' : null;
    return {
      id: row.id,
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
