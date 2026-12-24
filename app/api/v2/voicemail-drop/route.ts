import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { resolveRecordableControlId } from '@/lib/telephony/telnyx/recording';
import { hasCallTools } from '@/lib/v2/plan-server';
import { playMessage, savedMessage } from '@/lib/voicemail/drop-on-call';

/** Leave the user's recorded message on the call they are on. The browser ends the call when the message is over. */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  if (!(await hasCallTools(supabase, user.id))) return NextResponse.json({ error: 'Leaving a recorded message comes with a plan.' }, { status: 403 });

  const body = (await request.json().catch(() => ({}))) as { call?: unknown };
  const id = typeof body.call === 'string' ? body.call : '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'This call is not ready yet. Try again in a moment.' }, { status: 400 });

  const { data: call } = await supabase.from('calls').select('id, direction, status, telnyx_call_id, telnyx_webrtc_leg_id').eq('id', id).eq('user_id', user.id).maybeSingle();
  if (!call) return NextResponse.json({ error: 'This call is not ready yet. Try again in a moment.' }, { status: 404 });
  if (call.direction === 'inbound') return NextResponse.json({ error: 'Your message is for calls you make.' }, { status: 409 });
  if (call.status === 'completed') return NextResponse.json({ error: 'This call is already over.' }, { status: 409 });
  if (!(await savedMessage(supabase, user.id))) return NextResponse.json({ error: 'Record your voicemail message in Settings first.' }, { status: 409 });

  const line = resolveRecordableControlId(call);
  if (!line?.startsWith('v3:')) return NextResponse.json({ error: 'This call is not ready yet. Try again in a moment.' }, { status: 409 });
  const seconds = await playMessage(supabase, user.id, line, call.id as string, 'both');
  if (seconds === null) {
    console.error('[v2/voicemail-drop] not played | call:', call.id);
    return NextResponse.json({ error: 'Your message could not be played. Say it yourself after the beep.' }, { status: 502 });
  }
  return NextResponse.json({ ok: true, seconds });
}
