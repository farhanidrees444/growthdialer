import { isWhopSelected } from './whop';
import { planOf } from '@/lib/v2/plan-server';
import { trialStop } from '@/lib/v2/trial';
import { HOME_COUNTRIES } from '@/lib/v2/wallet';
import { phoneInfo } from '@/lib/v2/phone-info';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { apiForbidden } from '@/lib/api/errors';
import { isBillingEnabled } from '@/lib/billing/billing-flag';

/** Billing states that block outbound calling and power dial. */
const BLOCKED_STATUSES = new Set(['past_due', 'canceled', 'unpaid']);

/**
 * Returns null when the user may place calls; otherwise a 403 response.
 * Free plans are always allowed regardless of plan_status.
 */
export async function assertUserCanPlaceCalls(
  supabase: SupabaseClient,
  userId: string,
  _authenticatedUser?: Pick<User, 'id' | 'created_at' | 'email_confirmed_at' | 'phone_confirmed_at'>,
  /** The number being called, when known: a trial calls the US and Canada only. */
  to?: string,
): Promise<NextResponse | null> {
  // Billing bypass: no gating while billing is disabled.
  if (!isBillingEnabled()) return null;

  if (isWhopSelected()) {
    // The plan of the account: in a team that is the owner's. A paid plan calls; a new account
    // calls while its free trial lasts; accounts from before billing stay open.
    const account = await planOf(supabase, userId);
    if (account.plan !== 'trial' || !account.trial) return null;
    if (account.trial.over) return apiForbidden(trialStop(account.trial), 'BILLING_BLOCKED');
    if (to && !HOME_COUNTRIES.includes(phoneInfo(to).country ?? '')) return apiForbidden('Calls outside the US and Canada open when you choose a plan.', 'BILLING_BLOCKED');
    return null;
  }

  const { data: settings, error } = await supabase
    .from('user_settings')
    .select('plan, plan_status')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    return apiForbidden('Could not verify billing status', 'FORBIDDEN');
  }

  const plan = (settings?.plan as string | null) ?? 'free';
  if (plan === 'free' || plan === 'starter') {
    return null;
  }

  const status = (settings?.plan_status ?? 'active').toLowerCase();
  if (BLOCKED_STATUSES.has(status)) {
    return apiForbidden(
      'Calling is paused — update billing in Settings to restore your account.',
      'BILLING_BLOCKED',
    );
  }

  return null;
}

/** @deprecated Use assertUserCanPlaceCalls — workspace billing removed. */
export async function assertWorkspaceCanPlaceCalls(
  supabase: SupabaseClient,
  userIdOrWorkspaceId: string,
): Promise<NextResponse | null> {
  return assertUserCanPlaceCalls(supabase, userIdOrWorkspaceId);
}
