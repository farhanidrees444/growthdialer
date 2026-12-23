import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { waitingCallers } from '@/lib/v2/waiting-callers';

/** Number of callers waiting for a call back (last 14 days), for the menu badge. */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const found = await waitingCallers(supabase, user.id);
  if ('error' in found) {
    console.error('[v2/inbox-count] query failed:', found.error);
    return NextResponse.json({ error: 'Could not load' }, { status: 500 });
  }
  // New texts count too. The table may not exist yet on an older database: then there are none.
  const { count } = await supabase.from('text_messages').select('id', { count: 'exact', head: true })
    .eq('user_id', user.id).eq('direction', 'incoming').is('read_at', null);
  return NextResponse.json({ waiting: found.list.length + (count ?? 0), texts: count ?? 0 });
}
