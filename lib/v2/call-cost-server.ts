/** Saves what a call leg cost and takes from the calling balance what the plan does not cover. Internal only. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { readLegCost, type LegCost } from '@/lib/v2/call-cost';
import { chargeFor, monthStart } from '@/lib/v2/wallet';
import { phoneInfo } from '@/lib/v2/phone-info';
import { planOf } from '@/lib/v2/plan-server';
import { teamOf } from '@/lib/v2/team-of';

/** The database does not have this table, column or function yet. */
const missing = (code?: string) => ['42P01', 'PGRST205', '42703', 'PGRST204', '42883', 'PGRST202'].includes(code ?? '');
const TAKEN = '23505';

interface Owner { userId: string | null; callId: string | null; other: string | null }

async function ownerOf(supabase: SupabaseClient, controlId: string | null, sessionId: string | null): Promise<Owner> {
  for (const [column, value] of [['telnyx_call_id', controlId], ['telnyx_webrtc_leg_id', controlId], ['telnyx_session_id', sessionId], ['telnyx_session_id', controlId]] as const) {
    if (!value) continue;
    const { data } = await supabase.from('calls').select('id, user_id, to_number, from_number').eq(column, value).order('created_at', { ascending: false }).limit(1).maybeSingle();
    // `to_number` is the other person on a call we placed, and our own number on a call we received: the price follows it.
    if (data) return { userId: data.user_id as string, callId: data.id as string, other: (data.to_number ?? data.from_number) as string | null };
  }
  // One of several lines dialed at once: the leg knows its round, the round knows its user.
  if (controlId) {
    const { data: leg } = await supabase.from('parallel_dial_legs').select('call_id, session_id, phone').eq('telnyx_call_id', controlId).maybeSingle();
    if (leg?.session_id) {
      const { data: round } = await supabase.from('parallel_dial_sessions').select('user_id').eq('id', leg.session_id).maybeSingle();
      return { userId: (round?.user_id as string | undefined) ?? null, callId: (leg.call_id as string | null) ?? null, other: (leg.phone as string | null) ?? null };
    }
  }
  return { userId: null, callId: null, other: null };
}

/** Before the balance existed: the cost alone. Also used when nobody can be found for the leg. */
async function saveCostOnly(supabase: SupabaseClient, leg: LegCost, owner: Owner): Promise<void> {
  const { error } = await supabase.from('usage_costs').upsert({
    user_id: owner.userId, kind: 'call', call_id: owner.callId, provider_ref: leg.ref,
    provider_cost: leg.cost, currency: leg.currency, billed_seconds: leg.seconds, parts: leg.parts,
  }, { onConflict: 'provider_ref' });
  if (error && !missing(error.code)) console.error('[call-cost] not saved:', error.message);
}

async function sumOnCall(supabase: SupabaseClient, callId: string | null): Promise<void> {
  if (!callId) return;
  // A call can have more than one leg (browser side and phone side): the call shows their sum.
  const { data: rows } = await supabase.from('usage_costs').select('provider_cost').eq('call_id', callId);
  const sum = (rows ?? []).reduce((s, r) => s + Number(r.provider_cost), 0);
  const { error } = await supabase.from('calls').update({ provider_cost: Math.round(sum * 1e6) / 1e6 }).eq('id', callId);
  if (error && !missing(error.code)) console.error('[call-cost] call not updated:', error.message);
}

export async function saveLegCost(supabase: SupabaseClient, payload: unknown, now = new Date()): Promise<void> {
  const leg = readLegCost(payload);
  if (!leg) return;
  const owner = await ownerOf(supabase, leg.controlId, leg.sessionId);
  if (!owner.userId) { await saveCostOnly(supabase, leg, owner); return; }

  const { data: seen } = await supabase.from('usage_costs').select('id').eq('provider_ref', leg.ref).maybeSingle();
  if (seen) return;

  const country = phoneInfo(owner.other).country;
  const used = await supabase.rpc('usage_home_seconds', { p_user: owner.userId, p_from: monthStart(now).toISOString() });
  if (used.error) {
    if (!missing(used.error.code)) console.error('[call-cost] minutes not read:', used.error.message);
    await saveCostOnly(supabase, leg, owner); await sumOnCall(supabase, owner.callId); return;
  }
  const { limits } = await planOf(supabase, owner.userId);
  const charged = chargeFor({ cost: leg.cost, country, usedSeconds: Number(used.data ?? 0), includedMinutes: limits.callMinutes });

  const row = {
    user_id: owner.userId, kind: 'call', call_id: owner.callId, provider_ref: leg.ref,
    provider_cost: leg.cost, currency: leg.currency, billed_seconds: leg.seconds, parts: leg.parts, country, charged,
  };
  // The call's minutes count once, on the first of its legs that reports them.
  const seconds = owner.callId && leg.seconds && leg.seconds > 0 ? leg.seconds : 0;
  let saved = await supabase.from('usage_costs').insert({ ...row, counted_seconds: seconds });
  if (saved.error?.code === TAKEN && seconds > 0) saved = await supabase.from('usage_costs').insert({ ...row, counted_seconds: 0 });
  if (saved.error) {
    if (saved.error.code === TAKEN) return;
    if (missing(saved.error.code)) { await saveCostOnly(supabase, leg, owner); await sumOnCall(supabase, owner.callId); return; }
    console.error('[call-cost] not saved:', saved.error.message); return;
  }
  await sumOnCall(supabase, owner.callId);

  if (charged > 0) {
    const { ownerId } = await teamOf(supabase, owner.userId);
    const paid = await supabase.rpc('wallet_apply', { p_owner: ownerId, p_user: owner.userId, p_kind: 'call', p_amount: -charged, p_ref: `call:${leg.ref}`, p_call: owner.callId, p_note: country });
    if (paid.error) console.error('[call-cost] balance not changed:', paid.error.message);
  }
}
