/** Which plan an account is on, read on the server. Internal only. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { hasSubscriptionAccess } from '@/lib/billing/catalog';
import { isWhopSelected, whopSandbox } from '@/lib/billing/whop';
import { createServiceClient } from '@/lib/supabase/service';
import { teamOf } from '@/lib/v2/team-of';
import { LIMITS, OPEN, isPlan, type Limits, type PlanKey } from '@/lib/v2/plan';

export interface AccountPlan { plan: PlanKey | 'trial'; limits: Limits }

/** A paid plan when the subscription is live; otherwise the trial, where everything is open. */
export async function ownPlanOf(supabase: SupabaseClient, userId: string): Promise<AccountPlan> {
  const { data } = await supabase
    .from('subscriptions')
    .select('plan, status, current_period_end, billing_provider, whop_sandbox')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const live = data
    ? isWhopSelected()
      ? data.billing_provider === 'whop' && data.whop_sandbox === whopSandbox() && hasSubscriptionAccess(data.status as string, data.current_period_end as string | null)
      : data.status === 'active' || data.status === 'trialing'
    : false;
  return live && isPlan(data?.plan) ? { plan: data.plan, limits: LIMITS[data.plan] } : { plan: 'trial', limits: OPEN };
}

/** What someone may use: in a team that is the plan of its owner, otherwise their own. */
export async function planOf(supabase: SupabaseClient, userId: string): Promise<AccountPlan> {
  const team = await teamOf(supabase, userId);
  const service = team.ownerId === userId ? null : createServiceClient();
  return service ? ownPlanOf(service, team.ownerId) : ownPlanOf(supabase, userId);
}
