import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * Find the saved record of a call from the ids the browser knows for it,
 * so notes and the call result can be saved against the right call.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { ids?: unknown };
  const ids = (Array.isArray(body.ids) ? body.ids : [])
    .filter((v): v is string => typeof v === 'string' && /^[\w:-]{10,120}$/.test(v))
    .slice(0, 6);
  if (ids.length === 0) return NextResponse.json({ id: null });

  for (const column of ['telnyx_call_id', 'telnyx_webrtc_leg_id'] as const) {
    const { data } = await supabase
      .from('calls')
      .select('id, lead_id')
      .eq('user_id', user.id)
      .in(column, ids)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (data?.id) return NextResponse.json({ id: data.id, leadId: data.lead_id ?? null });
  }
  return NextResponse.json({ id: null });
}
