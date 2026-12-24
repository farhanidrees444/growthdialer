/** Which plan an account is on, read on the server. Internal only. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { hasSubscriptionAccess } from '@/lib/billing/catalog';
import { isWhopSelected, whopSandbox } from '@/lib/billing/whop';
import { createServiceClient } from '@/lib/supabase/service';
import { teamOf } from '@/lib/v2/team-of';
import { LIMITS, OPEN, isPlan, type Limits, type PlanKey } from '@/lib/v2/plan';
import { TRIAL_MINUTES, trialOf, trialStart, type Trial } from '@/lib/v2/trial';
import { isBillingEnabled } from '@/lib/billing/billing-flag';
import { isGrandfatheredBillingAccess } from '@/lib/billing/access-rollout';

/** The trial is for calling: the power dialer, leads and reports, from one shared GrowthDialer number. Everything else comes with a plan (owner, 25 Dec 2026). The receptionist is decided in receptionist-server. */
export const TRIAL_LIMITS: Limits = { lines: 1, numbers: 0, transcripts: false, receptionist: false, receptionistMinutes: 0, callMinutes: TRIAL_MINUTES, callTools: false };

export interface AccountPlan { plan: PlanKey | 'trial'; limits: Limits; /** Set for a new account on the free trial, or one whose plan ended. Not set for accounts from before billing. */ trial?: Trial }

/** Seconds of calls the account has made, for the trial's minutes. The owner and the people in their team. */
async function calledSeconds(service: SupabaseClient, ownerId: string): Promise<number> {
  const { data: people } = await service.from('team_people').select('user_id').eq('owner_id', ownerId).eq('status', 'active');
  const ids = [ownerId, ...((people ?? []).map((p) => p.user_id as string).filter(Boolean))];
  const { data, error } = await service.from('calls').select('duration_seconds').in('user_id', ids).gt('duration_seconds', 0).limit(5000);
  if (error) return 0;
  return (data ?? []).reduce((sum, c) => sum + Number(c.duration_seconds ?? 0), 0);
}

/** A paid plan when the subscription is live. Otherwise the free trial, or for accounts from before billing, everything open. */
export async function ownPlanOf(supabase: SupabaseClient, userId: string): Promise<AccountPlan> {
  const { data } = await supabase
    .from('subscriptions')
    .select('plan, status, current_period_end, billing_provider, whop_sandbox')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const provider = Boolean(data && data.billing_provider === 'whop' && data.whop_sandbox === whopSandbox());
  const live = data
    ? isWhopSelected()
      ? provider && hasSubscriptionAccess(data.status as string, data.current_period_end as string | null)
      : data.status === 'active' || data.status === 'trialing'
    : false;
  if (live && isPlan(data?.plan)) return { plan: data.plan, limits: LIMITS[data.plan] };
  // Billing off, or nothing to check with: everything stays open, as before.
  const service = isBillingEnabled() && isWhopSelected() ? createServiceClient() : null;
  if (!service) return { plan: 'trial', limits: OPEN };
  try {
    const { data: found } = await service.auth.admin.getUserById(userId);
    const user = found?.user;
    if (!user) return { plan: 'trial', limits: OPEN };
    if (isGrandfatheredBillingAccess(user.created_at, provider, user.email_confirmed_at || user.phone_confirmed_at)) return { plan: 'trial', limits: OPEN };
    const trial = trialOf(trialStart(user.created_at), await calledSeconds(service, userId), Date.now(), provider);
    return { plan: 'trial', limits: TRIAL_LIMITS, trial };
  } catch {
    return { plan: 'trial', limits: OPEN };
  }
}

/** Whether this person's calls can be recorded and use the other call tools. When it cannot be read, a paying customer must not lose a recording. */
export const hasCallTools = (supabase: SupabaseClient, userId: string): Promise<boolean> =>
  planOf(supabase, userId).then((p) => p.limits.callTools).catch(() => true);

/** What someone may use: in a team that is the plan of its owner, otherwise their own. */
export async function planOf(supabase: SupabaseClient, userId: string): Promise<AccountPlan> {
  const team = await teamOf(supabase, userId);
  const service = team.ownerId === userId ? null : createServiceClient();
  return service ? ownPlanOf(service, team.ownerId) : ownPlanOf(supabase, userId);
}
