import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/** Mark a caller as done (nothing left to do for them), or move them back to waiting. */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { id?: unknown; done?: unknown };
  if (typeof body.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.id) || typeof body.done !== 'boolean') {
    return NextResponse.json({ error: 'Choose a call.' }, { status: 400 });
  }
  const { data, error } = await supabase.from('calls')
    .update({ handled_at: body.done ? new Date().toISOString() : null })
    .eq('id', body.id).eq('user_id', user.id).select('id').maybeSingle();
  if (error) {
    console.error('[v2/inbox/done] failed:', error.message);
    return NextResponse.json({ error: 'Could not save this.' }, { status: 500 });
  }
  if (!data) return NextResponse.json({ error: 'That call was not found.' }, { status: 404 });
  return NextResponse.json({ ok: true, done: body.done });
}
