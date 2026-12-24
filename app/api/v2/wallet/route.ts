import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { teamOf } from '@/lib/v2/team-of';
import { planOf } from '@/lib/v2/plan-server';
import { MIN_TOP_UP, monthStart } from '@/lib/v2/wallet';
import { TOP_UP_AMOUNTS, topUpReady } from '@/lib/billing/top-up';

/** The calling balance, this month's included minutes, and the latest entries (owner only). Read-only. */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const service = createServiceClient();
  if (!service) return NextResponse.json({ error: 'Not available right now.' }, { status: 503 });
  const [team, { limits }] = await Promise.all([teamOf(supabase, user.id), planOf(supabase, user.id)]);
  const [wallet, used, entries] = await Promise.all([
    service.from('wallets').select('balance, auto_top_up, top_up_below, top_up_amount').eq('owner_id', team.ownerId).maybeSingle(),
    service.rpc('usage_home_seconds', { p_user: user.id, p_from: monthStart(new Date()).toISOString() }),
    team.role === 'owner'
      ? service.from('wallet_entries').select('id, kind, amount, note, created_at').eq('owner_id', team.ownerId).order('created_at', { ascending: false }).limit(30)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (wallet.error || used.error) return NextResponse.json({ ready: false, balance: 0, minTopUp: MIN_TOP_UP, month: { usedMinutes: 0, includedMinutes: limits.callMinutes }, entries: [] });
  return NextResponse.json({
    ready: true, canAdd: team.role === 'owner' && topUpReady(), amounts: TOP_UP_AMOUNTS, balance: Number(wallet.data?.balance ?? 0), minTopUp: MIN_TOP_UP,
    month: { usedMinutes: Math.ceil(Number(used.data ?? 0) / 60), includedMinutes: limits.callMinutes },
    entries: (entries.data ?? []).map((e) => ({ id: e.id, kind: e.kind, amount: Number(e.amount), note: e.note, at: e.created_at })),
  });
}
