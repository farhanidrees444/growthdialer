import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { callResult, contactLabel, mergeLegs, type CallRowLite } from '@/lib/v2/call-view';
import { waitingCount } from '@/lib/v2/inbox-view';

/** Number of callers waiting for a call back (last 14 days), for the menu badge. */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const { data, error } = await supabase
    .from('calls')
    .select('id, direction, status, disposition, answered_at, duration_seconds, from_number, to_number, created_at, started_at, lead_id, leads:lead_id (name, company)')
    .eq('user_id', user.id)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(1500);
  if (error) {
    console.error('[v2/inbox-count] query failed:', error.message);
    return NextResponse.json({ error: 'Could not load' }, { status: 500 });
  }

  const calls = mergeLegs((data ?? []) as unknown as CallRowLite[]).map((row) => ({
    id: row.id,
    contact: contactLabel(row),
    number: (row.direction === 'inbound' ? row.from_number : row.to_number) ?? null,
    direction: row.direction === 'inbound' ? 'incoming' as const : 'outgoing' as const,
    result: callResult(row),
    at: row.started_at ?? row.created_at,
  }));
  return NextResponse.json({ waiting: waitingCount(calls) });
}
