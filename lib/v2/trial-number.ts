/** The one GrowthDialer number every free trial calls from. A plan brings people their own business number. Server only. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { planOf } from '@/lib/v2/plan-server';

/** Shared by everyone on a trial, so each person gets fewer calls a day than on a number of their own. */
export const TRIAL_CALLS_A_DAY = 40;
export const trialNumber = (): string => process.env.TRIAL_CALLER_NUMBER?.trim() || '+15413644605';

/** The shared number while this account's trial can call; otherwise null. */
export async function trialCallerNumber(supabase: SupabaseClient, userId: string): Promise<string | null> {
  const { trial } = await planOf(supabase, userId);
  return trial && !trial.over ? trialNumber() : null;
}
