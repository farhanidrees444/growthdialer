import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import {
  MIN_RECORDING_SECONDS, callResult, contactLabel, mergeLegs, type CallRowLite,
} from '@/lib/v2/call-view';

interface CallRowFull extends CallRowLite {
  recording_url: string | null;
  recording_supabase_path: string | null;
  recording_duration_seconds: number | null;
  transcript: string | null;
  ai_summary: unknown;
  notes: string | null;
}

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

  const { data, error } = await supabase
    .from('calls')
    .select(`id, direction, status, disposition, answered_at, duration_seconds,
      from_number, to_number, created_at, started_at, lead_id, notes,
      recording_url, recording_supabase_path, recording_duration_seconds, transcript, ai_summary,
      leads:lead_id (name, company)`)
    .eq('user_id', user.id)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(1500);

  if (error) {
    console.error('[v2/calls] query failed:', error.message);
    return NextResponse.json({ error: 'Could not load your calls' }, { status: 500 });
  }

  const calls = mergeLegs((data ?? []) as unknown as CallRowFull[]).map((row) => {
    const result = callResult(row);
    const seconds = (result === 'voicemail' ? row.recording_duration_seconds ?? row.duration_seconds : row.duration_seconds) ?? 0;
    const summary = Array.isArray(row.ai_summary)
      ? (row.ai_summary as unknown[]).filter((x) => typeof x === 'string').join(' ')
      : typeof row.ai_summary === 'string' ? row.ai_summary : null;
    return {
      id: row.id,
      contact: contactLabel(row),
      company: row.leads?.company ?? null,
      number: (row.direction === 'inbound' ? row.from_number : row.to_number) ?? null,
      direction: row.direction === 'inbound' ? 'incoming' : 'outgoing',
      result,
      disposition: row.disposition,
      seconds,
      at: row.started_at ?? row.created_at,
      hasRecording:
        Boolean(row.recording_url || row.recording_supabase_path)
        && (result === 'voicemail' || seconds > MIN_RECORDING_SECONDS),
      summary,
      transcript: row.transcript,
      notes: row.notes,
    };
  });

  // `capped` tells the page the oldest calls of a long range may be missing.
  return NextResponse.json({ calls, days, capped: (data ?? []).length >= 1500 });
}
