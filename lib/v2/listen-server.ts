/** A manager on a colleague's live call: hears both, speaks to the colleague only, or joins. Internal only. */
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ownPlanOf } from '@/lib/v2/plan-server';

/** Tried out on the owner's account first. `all` in the server settings opens it to every team with a plan. */
const FIRST_OWNERS = '03bbeb3b-0447-4db4-8fde-7a8afaac4a3f';
export async function listenOn(db: SupabaseClient, ownerId: string): Promise<boolean> {
  const allowed = (process.env.LISTEN_OWNER_IDS || FIRST_OWNERS).split(',').map((s) => s.trim());
  if (!allowed.includes('all') && !allowed.includes(ownerId)) return false;
  return (await ownPlanOf(db, ownerId)).limits.callTools;
}

/** The side of the call that belongs to our user, so "speak to them only" reaches them and never the customer. */
export function ownSide(call: { telnyx_call_id: string | null; telnyx_webrtc_leg_id: string | null }): string | null {
  const id = [call.telnyx_webrtc_leg_id, call.telnyx_call_id].find((x) => x?.startsWith('v3:'));
  return id ?? null;
}

const secret = () => process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
const sign = (userId: string, leg: string) => createHmac('sha256', secret()).update(`listen:${userId}:${leg}`).digest('hex');
/** Lets the browser name its own listening line later, and nobody else's. */
export const passFor = (userId: string, leg: string) => `${sign(userId, leg)}.${leg}`;
export function legOf(userId: string, pass: unknown): string | null {
  if (typeof pass !== 'string' || !secret()) return null;
  const at = pass.indexOf('.'), given = Buffer.from(pass.slice(0, at)), leg = pass.slice(at + 1), real = Buffer.from(sign(userId, leg));
  return at > 0 && given.length === real.length && timingSafeEqual(given, real) ? leg : null;
}
