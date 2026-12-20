import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { toE164 } from '@/lib/phone';

/** Version 2 settings: noise cancellation and call forwarding. */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data, error } = await supabase
    .from('user_settings')
    .select('noise_cancellation, inbound_forward_number')
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) {
    console.error('[v2/settings] load failed:', error.message);
    return NextResponse.json({ error: 'Could not load your settings' }, { status: 500 });
  }
  const forward = typeof data?.inbound_forward_number === 'string' ? data.inbound_forward_number.trim() : '';
  return NextResponse.json({
    noiseCancellation: data?.noise_cancellation === true,
    forwardNumber: forward || null,
    available: true,
  });
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { noiseCancellation?: unknown; forwardNumber?: unknown };
  const patch: Record<string, unknown> = {};

  if (typeof body.noiseCancellation === 'boolean') patch.noise_cancellation = body.noiseCancellation;

  if ('forwardNumber' in body) {
    if (body.forwardNumber === null || body.forwardNumber === '') {
      patch.inbound_forward_number = null;
    } else {
      const number = typeof body.forwardNumber === 'string' ? toE164(body.forwardNumber) : null;
      if (!number) {
        return NextResponse.json({ error: 'Enter the full number with country code, for example +1 555 123 4567.' }, { status: 400 });
      }
      // Forwarding to one of your own business numbers would loop the call.
      const { data: own } = await supabase
        .from('purchased_numbers')
        .select('id')
        .eq('user_id', user.id)
        .eq('phone_number', number)
        .neq('status', 'released')
        .limit(1)
        .maybeSingle();
      if (own) {
        return NextResponse.json({ error: 'This is one of your business numbers. Enter your mobile or desk phone instead.' }, { status: 400 });
      }
      patch.inbound_forward_number = number;
    }
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: 'Nothing to save' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('user_settings')
    .upsert({ user_id: user.id, ...patch }, { onConflict: 'user_id' })
    .select('noise_cancellation, inbound_forward_number')
    .maybeSingle();
  if (error) {
    console.error('[v2/settings] save failed:', error.message);
    return NextResponse.json({ error: 'Could not save this setting' }, { status: 500 });
  }
  return NextResponse.json({
    noiseCancellation: data?.noise_cancellation === true,
    forwardNumber: (data?.inbound_forward_number as string | null) || null,
    available: true,
  });
}
