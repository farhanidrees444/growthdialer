import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { telephonyRequest, TelephonyHttpError } from '@/lib/telephony/telnyx/http';
import { liveWordsOn, wordsChannel } from '@/lib/v2/live-words-server';
import { planOf } from '@/lib/v2/plan-server';

/**
 * Start live words on the user's own connected call.
 * Only on a call that is being recorded: the same consent rules and the same notice cover both.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!liveWordsOn(user.id)) return NextResponse.json({ started: false, reason: 'off' });
  if (!(await planOf(supabase, user.id)).limits.transcripts) return NextResponse.json({ started: false, reason: 'plan' });

  const body = (await request.json().catch(() => ({}))) as { call?: unknown };
  const id = typeof body.call === 'string' ? body.call : '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ started: false, reason: 'no_call' }, { status: 400 });

  const { data: call } = await supabase.from('calls').select('id, status, telnyx_call_id, was_recorded').eq('id', id).eq('user_id', user.id).maybeSingle();
  if (!call) return NextResponse.json({ started: false, reason: 'no_call' }, { status: 404 });
  if (call.status === 'completed') return NextResponse.json({ started: false, reason: 'call_over' });
  if (call.was_recorded !== true) {
    const { data: settings } = await supabase.from('user_settings').select('recording_mode').eq('user_id', user.id).maybeSingle();
    if (settings?.recording_mode !== 'always') return NextResponse.json({ started: false, reason: 'recording_off' });
  }
  // The recording starts a moment after pickup, so the browser asks again.
  if (call.was_recorded !== true || !String(call.telnyx_call_id ?? '').startsWith('v3:')) {
    return NextResponse.json({ started: false, reason: 'not_recorded' }, { status: 409 });
  }

  try {
    await telephonyRequest(`/calls/${encodeURIComponent(call.telnyx_call_id as string)}/actions/transcription_start`, {
      method: 'POST',
      body: JSON.stringify({
        transcription_engine: 'Deepgram',
        transcription_engine_config: { transcription_engine: 'Deepgram', transcription_model: 'deepgram/nova-3', language: 'en' },
        transcription_tracks: 'both',
        command_id: `words-${call.id}`,
      }),
    });
    console.log('[live-words] started | call:', call.id);
  } catch (err) {
    console.error('[live-words] start failed:', call.id, err instanceof TelephonyHttpError ? `${err.status} ${err.body.slice(0, 400)}` : err);
    return NextResponse.json({ started: false, reason: 'service_error' }, { status: 502 });
  }
  return NextResponse.json({ started: true, channel: wordsChannel(call.id) });
}
