import type { SupabaseClient } from '@supabase/supabase-js';
import { hasSubscriptionAccess } from '@/lib/billing/catalog';
import { isGrandfatheredBillingAccess } from '@/lib/billing/access-rollout';
import { whopSandbox } from '@/lib/billing/whop';
import { trialOf, trialStart } from '@/lib/v2/trial';

/**
 * Phone numbers are part of the paid plan. A number stays with its owner for
 * as long as the owner's account has billing access: an active or trialing
 * subscription with a future period end, or a grandfathered pre-billing
 * account. Numbers bought before billing launched carry no per-number
 * subscription id, so the per-number date alone must never decide release.
 *
 * Returns the set of user ids (from `userIds`) whose numbers are covered.
 * On any lookup error the user is treated as covered: keeping a number one
 * extra day costs cents, releasing a paying customer's number loses it.
 */
export async function findUsersWithNumberCoverage(
  supabase: SupabaseClient,
  userIds: string[],
): Promise<Set<string>> {
  const covered = new Set<string>();
  const unique = [...new Set(userIds.filter(Boolean))];
  if (!unique.length) return covered;

  const { data: subs, error } = await supabase
    .from('subscriptions')
    .select('user_id, status, current_period_end, billing_provider, whop_sandbox')
    .in('user_id', unique);

  if (error) {
    console.error('[NUMBER-COVERAGE] subscription lookup failed — keeping all numbers', error.message);
    unique.forEach((id) => covered.add(id));
    return covered;
  }

  const withProviderSub = new Set<string>();
  for (const sub of subs ?? []) {
    const row = sub as {
      user_id: string;
      status: string;
      current_period_end: string | null;
      billing_provider: string | null;
      whop_sandbox: boolean | null;
    };
    if (row.billing_provider === 'whop' && row.whop_sandbox !== whopSandbox()) continue;
    withProviderSub.add(row.user_id);
    if (hasSubscriptionAccess(row.status, row.current_period_end)) covered.add(row.user_id);
  }

  // Grandfathered accounts (created before billing launched, no provider sub).
  for (const userId of unique) {
    if (covered.has(userId) || withProviderSub.has(userId)) continue;
    try {
      const { data } = await supabase.auth.admin.getUserById(userId);
      const user = data?.user;
      if (
        user &&
        isGrandfatheredBillingAccess(
          user.created_at,
          false,
          user.email_confirmed_at || user.phone_confirmed_at,
        )
      ) {
        covered.add(userId);
      } else if (user && !trialOf(trialStart(user.created_at), 0).over) {
        // A new account keeps its number while the free trial lasts.
        covered.add(userId);
      }
    } catch (err) {
      console.error('[NUMBER-COVERAGE] user lookup failed — keeping numbers', userId, err);
      covered.add(userId);
    }
  }

  return covered;
}
