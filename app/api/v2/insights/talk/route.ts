import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { nameSpeakers, summaryText } from '@/lib/v2/ai-text';
import { MIN_RECORDING_SECONDS, callResult, contactLabel, mergeLegs, type CallRowLite } from '@/lib/v2/call-view';
import { planOf } from '@/lib/v2/plan-server';
import { voicemailTalk } from '@/lib/v2/greeting';
import { isDeskMessage } from '@/lib/v2/receptionist';
import { talkStats, type Talk } from '@/lib/v2/talk-stats';
import { scopeOf, withinTime } from '@/lib/v2/team-server';

type Row = CallRowLite & { user_id: string; transcript: string | null; ai_summary: unknown; telnyx_webrtc_leg_id: string | null; recording_url: string | null; recording_supabase_path: string | null };
const PERIODS = new Set([7, 30, 90]);
const GOOD = new Set(['interested', 'callback', 'meeting_booked']);

/** What the recorded talks say: who talks, what people answer, and the calls worth hearing. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const params = new URL(request.url).searchParams;
  const asked = Number(params.get('days') ?? 30), days = PERIODS.has(asked) ? asked : 30;
  const [scope, plan] = await Promise.all([scopeOf(supabase, user.id, params.get('person')), planOf(supabase, user.id)]);
  if (scope === 'denied') return NextResponse.json({ error: 'You cannot see this person.' }, { status: 403 });
  const db = scope?.db ?? supabase, ids = scope ? [...new Set(scope.people.map((p) => p.userId!))] : [user.id];
  // Only calls long enough to be kept can say anything.
  const { data, error } = await db.from('calls')
    .select('id, user_id, direction, status, disposition, answered_at, duration_seconds, from_number, to_number, created_at, started_at, transcript, ai_summary, telnyx_webrtc_leg_id, recording_url, recording_supabase_path, leads:lead_id (name, company)')
    .in('user_id', ids).gte('created_at', new Date(Date.now() - days * 86_400_000).toISOString()).gt('duration_seconds', MIN_RECORDING_SECONDS).order('created_at', { ascending: false }).limit(1000);
  if (error) {
    console.error('[v2/insights/talk] failed:', error.message);
    return NextResponse.json({ error: 'Could not load your talks' }, { status: 500 });
  }
  const all = (data ?? []) as unknown as Row[];
  const rows = mergeLegs(scope ? withinTime(all, scope.people) : all).filter((r) => callResult(r) === 'connected' && !isDeskMessage(r.transcript) && !voicemailTalk(r.transcript));
  const good = (r: Row) => GOOD.has(r.disposition ?? '');
  const talks = plan.limits.transcripts ? rows.filter((r) => r.transcript).map((r): Talk => {
    const leg = r.telnyx_webrtc_leg_id ?? '';
    const side = r.direction === 'inbound' ? 'them' as const : leg && !leg.startsWith('v3:') ? 'you' as const : null;
    return { id: r.id, who: contactLabel(r), text: nameSpeakers(r.transcript, side, contactLabel(r)) ?? '', seconds: r.duration_seconds ?? 0, good: good(r), at: r.started_at ?? r.created_at };
  }) : [];
  // Worth hearing: what went well first, then the longest.
  const worth = rows.filter((r) => r.recording_url || r.recording_supabase_path).sort((a, b) => Number(good(b)) - Number(good(a)) || (b.duration_seconds ?? 0) - (a.duration_seconds ?? 0)).slice(0, 6).map((r) => ({
    id: r.id, who: contactLabel(r), company: r.leads?.company ?? null, seconds: r.duration_seconds ?? 0, disposition: r.disposition, at: r.started_at ?? r.created_at,
    summary: plan.limits.transcripts ? summaryText(r.ai_summary) : null, by: r.user_id === user.id ? null : scope?.people.find((p) => p.userId === r.user_id)?.name ?? null,
  }));
  return NextResponse.json({ ...talkStats(talks), recorded: rows.filter((r) => r.recording_url || r.recording_supabase_path).length, worth, locked: !plan.limits.transcripts });
}
