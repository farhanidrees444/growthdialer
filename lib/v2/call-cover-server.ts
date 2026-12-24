/** Who pays for a call, checked before it starts. Server only. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { isBillingEnabled } from '@/lib/billing/billing-flag';
import { createServiceClient } from '@/lib/supabase/service';
import { phoneInfo } from '@/lib/v2/phone-info';
import { planOf } from '@/lib/v2/plan-server';
import { teamOf } from '@/lib/v2/team-of';
import { coverStop, monthStart } from '@/lib/v2/wallet';

/** Reads the account once and answers for any number of calls: null when the call may start, otherwise what to say. */
export async function callCover(supabase: SupabaseClient, userId: string): Promise<(phone: string) => string | null> {
  const service = isBillingEnabled() ? createServiceClient() : null;
  if (!service) return () => null;
  const [account, team] = await Promise.all([planOf(supabase, userId), teamOf(supabase, userId)]);
  const [used, wallet] = await Promise.all([
    service.rpc('usage_home_seconds', { p_user: userId, p_from: monthStart(new Date()).toISOString() }),
    service.from('wallets').select('balance').eq('owner_id', team.ownerId).maybeSingle(),
  ]);
  // When we cannot read the account, a paying customer's call is not stopped.
  if (used.error || wallet.error) { console.error('[cover] not read:', used.error?.message ?? wallet.error?.message); return () => null; }
  const rest = { trial: Boolean(account.trial), usedSeconds: Number(used.data ?? 0), includedMinutes: account.limits.callMinutes, balance: Number(wallet.data?.balance ?? 0) };
  return (phone) => coverStop({ ...rest, country: phoneInfo(phone).country });
}
