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
  return NextResponse.json({ waiting: found.list.length });
}
