import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/** Version 2 settings (one switch for now: noise cancellation). */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data, error } = await supabase
    .from('user_settings')
    .select('noise_cancellation')
    .eq('user_id', user.id)
    .maybeSingle();
  // The column may not exist yet on an older database: report it as unavailable.
  if (error) return NextResponse.json({ noiseCancellation: false, available: false });
  return NextResponse.json({ noiseCancellation: data?.noise_cancellation === true, available: true });
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { noiseCancellation?: unknown };
  if (typeof body.noiseCancellation !== 'boolean') {
    return NextResponse.json({ error: 'Choose on or off' }, { status: 400 });
  }

  const { error } = await supabase
    .from('user_settings')
    .upsert({ user_id: user.id, noise_cancellation: body.noiseCancellation }, { onConflict: 'user_id' });
  if (error) {
    console.error('[v2/settings] save failed:', error.message);
    return NextResponse.json({ error: 'Could not save this setting' }, { status: 500 });
  }
  return NextResponse.json({ noiseCancellation: body.noiseCancellation, available: true });
}
