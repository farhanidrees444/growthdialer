import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { ON_LINE, ownerMark } from '@/lib/parallel-dial/pickup-log';
import { pickupTime } from '@/lib/v2/pickup-time';

const DAYS = 30;

/** How fast the people who picked up in the last 30 days were on the user's line. */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  // Only the server reads this table; the entries are the signed-in user's own.
  const service = createServiceClient();
  if (!service) return NextResponse.json({ time: null });
  const { data, error } = await service.from('call_events').select('answer_response_time_ms')
    .eq('event_type', ON_LINE).eq('telnyx_status', ownerMark(user.id))
    .gte('received_at', new Date(Date.now() - DAYS * 86_400_000).toISOString())
    .order('received_at', { ascending: false }).limit(1000);
  if (error) {
    console.error('[v2/pickup-time]', error.message);
    return NextResponse.json({ error: 'Could not load this right now' }, { status: 500 });
  }
  return NextResponse.json({ time: pickupTime((data ?? []).map((r) => r.answer_response_time_ms as number | null).filter((ms): ms is number => ms !== null)) });
}
