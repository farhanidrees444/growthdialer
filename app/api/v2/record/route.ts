import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { maybeAutoStartRecording } from '@/lib/recordings/auto-start';

export const maxDuration = 30;

/**
 * Record a call the moment it connects in the browser, when the user has "Record calls" on.
 * The voice service's own event does the same; whichever comes first starts it, once.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { call_id?: unknown };
  const callId = typeof body.call_id === 'string' ? body.call_id.trim() : '';
  if (!/^[\w:-]{10,120}$/.test(callId)) return NextResponse.json({ recording: false, reason: 'no_call' });

  // Only the user's own call. The row is written a moment after dialing, so the browser asks again on 404.
  const { data: call } = await supabase
    .from('calls')
    .select('id, user_id, direction, to_number, from_number, telnyx_call_id, telnyx_webrtc_leg_id, was_recorded, status')
    .eq('user_id', user.id)
    .or(`telnyx_call_id.eq.${callId},telnyx_webrtc_leg_id.eq.${callId}`)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const mainId = (call?.telnyx_call_id as string | null | undefined) ?? '';
  if (!call || !mainId.startsWith('v3:')) return NextResponse.json({ recording: false, reason: 'call_not_ready' }, { status: 404 });

  if (call.status === 'completed') return NextResponse.json({ recording: false, reason: 'call_over' });

  const recording = await maybeAutoStartRecording(supabase, call, mainId);
  return NextResponse.json({ recording });
}
