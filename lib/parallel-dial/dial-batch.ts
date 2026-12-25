import type { SupabaseClient } from '@supabase/supabase-js';
import { toE164 } from '@/lib/phone';
import { fetchDialerQueueLeads } from '@/lib/dialer/queue-query';
import type { DialerQueueConfig } from '@/lib/dialer/queue-query';
import type { LeadRecord } from '@/lib/dialer/dialer-types';
import {
  noteCallerIdUsed,
  prefetchUserCallerNumbers,
  resolveCallerIdFromCache,
} from '@/lib/dialer/resolve-caller-id';
import { CALLER_ID_CAP_MESSAGE, CALLER_ID_CAP_REASON } from '@/lib/dialer/caller-id-caps';
import type { ParallelDialLeg, ParallelDialSession } from './types';
import { resolveWorkspaceOutboundTrust } from '@/lib/compliance/workspace-trust';
import { resolveVoiceWebhookUrl } from '@/lib/voice/webhook-url';
import { getTelephonyProvider } from '@/lib/telephony';
import { triggerParallelLegTrackingAsync } from './leg-tracking';
import { releaseSessionIfIdle } from './handle-answered';
import { callCover } from '@/lib/v2/call-cover-server';
import { planOf } from '@/lib/v2/plan-server';
import { trialCallSeconds } from '@/lib/v2/trial';
import { checkDialAllowed } from '@/lib/compliance/dial-guard';
import { TelephonyHttpError } from '@/lib/telephony/telnyx/http';
import { noRoom } from '@/lib/v2/round';

/** Not one call of the round could go out because too many are going on already. Nobody was called. */
export class LinesFullError extends Error {
  readonly code = 'lines_full';
  constructor() {
    super('All our phone lines are busy at the moment, so nobody was called. Wait a minute, then try again.');
    this.name = 'LinesFullError';
  }
}

/** Every caller ID is at/over today's safe calling limit. */
export class CallerIdCapError extends Error {
  readonly code = CALLER_ID_CAP_REASON;
  constructor(message = CALLER_ID_CAP_MESSAGE) {
    super(message);
    this.name = 'CallerIdCapError';
  }
}

/** The Do Not Call list could not be read, so nobody was called. */
export class UncheckedError extends Error {
  readonly code = 'unchecked';
}

export async function dialParallelBatch(
  supabase: SupabaseClient,
  session: ParallelDialSession,
  userId: string,
  options: {
    excludeLeadIds?: string[];
    queueConfig?: DialerQueueConfig;
  } = {},
): Promise<{ legs: ParallelDialLeg[]; leads: LeadRecord[]; full?: boolean }> {
  const provider = getTelephonyProvider();
  if (!provider.isConfigured()) {
    throw new Error('Voice dial application is not configured');
  }

  const baseConfig: DialerQueueConfig = {
    ...(session.queue_config ?? { tab: 'queue', sort: 'priority' }),
    ...options.queueConfig,
  };
  // Compliance: force the calling-hours post-filter and over-fetch a little so
  // leads the guard skips (DNC / outside 8am–9pm) don't shrink the batch.
  const queueConfig: DialerQueueConfig = {
    ...baseConfig,
    filters: { ...baseConfig.filters, tzSafe: true },
    limit: Math.min(session.lines_count * 3, 30),
    offset: 0,
    excludeIds: options.excludeLeadIds ?? [],
  };

  // Single-user mode: queue leads are scoped by user_id. (Previously this
  // passed session.workspace_id, which is null since workspace tenancy was
  // removed — the queue query then matched zero leads.)
  // Server-side dial guard per lead: blocked leads are skipped, the batch continues.
  // The plan or the calling balance has to pay for each call.
  const [cover, { trial }] = await Promise.all([callCover(supabase, userId), planOf(supabase, userId)]);
  let unpaid: string | null = null;
  let unchecked: string | null = null;
  const allowed = async (leads: LeadRecord[]) => {
    const decisions = await Promise.all(leads.map((lead) => checkDialAllowed(supabase, {
      userId, phone: lead.phone, leadId: lead.id, lead: { dnc: lead.dnc, status: lead.status },
    })));
    return leads.filter((lead, i) => {
      const decision = decisions[i];
      if (!decision.allowed) {
        if (decision.reason === 'unchecked') unchecked = decision.message;
        return false;
      }
      const stop = cover(lead.phone);
      unpaid = stop ?? unpaid;
      return !stop;
    });
  };
  const allowedLeads: LeadRecord[] = [];
  if (baseConfig.onlyIds) {
    // Chosen leads are called in the order they were given. A few are read at a time, so the request stays small however long the list is.
    const called = new Set(options.excludeLeadIds ?? []);
    const left = baseConfig.onlyIds.filter((id) => !called.has(id));
    const step = Math.max(10, session.lines_count * 6);
    for (let i = 0; i < left.length && allowedLeads.length < session.lines_count; i += step) {
      const ids = left.slice(i, i + step);
      const { data: found, error } = await fetchDialerQueueLeads(supabase, userId, { ...queueConfig, onlyIds: ids, excludeIds: [], limit: step });
      if (error) throw error;
      const place = new Map(ids.map((id, n) => [id, n]));
      const inOrder = [...((found ?? []) as LeadRecord[])].sort((x, y) => (place.get(x.id) ?? 0) - (place.get(y.id) ?? 0));
      allowedLeads.push(...(await allowed(inOrder)));
    }
  } else {
    const { data: found, error } = await fetchDialerQueueLeads(supabase, userId, queueConfig);
    if (error) throw error;
    allowedLeads.push(...(await allowed((found ?? []) as LeadRecord[])));
  }
  allowedLeads.splice(session.lines_count);
  // Not "everyone was called": the round waits, and these people are asked about again.
  if (!allowedLeads.length && unchecked) throw new UncheckedError(unchecked);
  if (!allowedLeads.length && unpaid) throw new CallerIdCapError(unpaid);
  if (!allowedLeads.length) return { legs: [], leads: [] };

  const numberCache = await prefetchUserCallerNumbers(supabase, userId);
  if (!numberCache.numbers.length) {
    throw new Error('No active caller ID — extend or add a number in My Numbers');
  }

  // Assign caller IDs up front (cap-aware local presence + rotation), counting
  // each pick so lines in the same batch spread across numbers. Leads beyond
  // today's remaining capacity are left in the queue.
  const assignments: { lead: LeadRecord; fromNumber: string }[] = [];
  for (const lead of allowedLeads) {
    const pick = resolveCallerIdFromCache(numberCache, lead.phone);
    if (pick.allCapped || !pick.fromNumber) break;
    noteCallerIdUsed(numberCache, pick.fromNumber);
    assignments.push({ lead, fromNumber: pick.fromNumber });
  }
  if (!assignments.length) throw new CallerIdCapError();
  const leads = assignments.map((a) => a.lead);

  const batchNumber = session.total_batches + 1;
  const webhookUrl = resolveVoiceWebhookUrl();
  if (!webhookUrl) {
    throw new Error('Voice webhook URL is not configured');
  }

  // The finer detection: it tells voicemail from a person far more reliably than the basic one.
  const amd = session.amd_enabled ? 'premium' : 'disabled';
  const workspaceId = session.workspace_id ?? '';
  const trust = workspaceId
    ? await resolveWorkspaceOutboundTrust(supabase, workspaceId, numberCache.numbers[0]?.phone_number ?? '')
    : {
      workspace_id: workspaceId,
      from_display_name: 'GrowthDialer',
      stir_attestation: 'none' as const,
      ten_dlc_campaign_id: null,
      cnam_registered: false,
      trust_tier: 'unverified' as const,
    };

  let full = false;
  const dialLead = async (lead: LeadRecord, fromNumber: string): Promise<ParallelDialLeg | null> => {
    const e164 = toE164(lead.phone);
    if (!e164) return null;

    const { data: legRow, error: legErr } = await supabase
      .from('parallel_dial_legs')
      .insert({
        session_id: session.id,
        lead_id: lead.id,
        lead_name: lead.name,
        phone: e164,
        status: 'dialing',
        batch_number: batchNumber,
      })
      .select('*')
      .single();

    if (legErr || !legRow) {
      console.error('[PARALLEL] leg insert failed:', legErr);
      return null;
    }

    try {
      const place = () => provider.makeCall({
        tenantId: userId,
        agentId: userId,
        to: e164,
        from: fromNumber,
        leadId: lead.id,
        webhookUrl,
        amd,
        timeoutSecs: 30,
        ...(trial ? { maxSeconds: trialCallSeconds(trial) + 30 } : {}),
        parallelSessionId: session.id,
        parallelLegId: legRow.id,
        trust,
      });
      // Too many requests in one second is not the same as no free line: that passes, so it is asked once more.
      const handle = await place().catch(async (err) => {
        if (!(err instanceof TelephonyHttpError) || err.status !== 429) throw err;
        await new Promise((done) => setTimeout(done, 1100));
        return place();
      });

      const { data: updatedLeg } = await supabase
        .from('parallel_dial_legs')
        .update({
          telnyx_call_id: handle.callControlId,
          call_id: handle.dbCallId,
        })
        .eq('id', legRow.id)
        .select('*')
        .single();

      // The round was stopped while this call was on its way out: it must not ring.
      if (updatedLeg?.status === 'canceled') {
        await provider.hangupCall(handle.callControlId).catch((err) => console.error('[PARALLEL] late hangup failed:', err));
        await supabase.from('parallel_dial_legs').update({ call_id: null }).eq('id', legRow.id);
        await supabase.from('calls').delete().eq('telnyx_call_id', handle.callControlId).is('answered_at', null);
        return { ...(updatedLeg as ParallelDialLeg), call_id: null };
      }
      // It may have been picked up already. Only a line that is still being dialed is now ringing.
      const { data: ringing } = await supabase
        .from('parallel_dial_legs')
        .update({ status: 'ringing', updated_at: new Date().toISOString() })
        .eq('id', legRow.id)
        .eq('status', 'dialing')
        .select('*')
        .maybeSingle();

      triggerParallelLegTrackingAsync({
        event: 'batch_started',
        session_id: session.id,
        leg_id: legRow.id,
        user_id: userId,
        workspace_id: session.workspace_id,
        telnyx_call_id: handle.callControlId,
        phone: e164,
        lead_id: lead.id,
        at: new Date().toISOString(),
      });

      return ((ringing ?? updatedLeg) as ParallelDialLeg | null) ?? null;
    } catch (err) {
      if (err instanceof TelephonyHttpError && noRoom(err.status, err.body)) full = true;
      console.error(`[PARALLEL] dial failed for ${e164}:`, err, err instanceof TelephonyHttpError ? err.body.slice(0, 300) : '');
      const { data: failed } = await supabase
        .from('parallel_dial_legs')
        .update({ status: 'failed', updated_at: new Date().toISOString() })
        .eq('id', legRow.id)
        .select('*')
        .maybeSingle();
      return failed as ParallelDialLeg | null;
    }
  };

  // From here on someone may pick up. Set before the first call goes out: a voicemail can answer within a second.
  // A session that was stopped in the meantime stays stopped.
  const { data: goes } = await supabase.from('parallel_dial_sessions').update({ status: 'dialing', updated_at: new Date().toISOString() })
    .eq('id', session.id).in('status', ['active', 'paused']).select('id').maybeSingle();
  if (!goes) return { legs: [], leads: [] };

  // Genuine race — originate every line concurrently, not sequentially.
  const settled = await Promise.allSettled(
    assignments.map(({ lead, fromNumber }) => dialLead(lead, fromNumber)),
  );

  const legs = settled
    .filter((r): r is PromiseFulfilledResult<ParallelDialLeg | null> => r.status === 'fulfilled')
    .map((r) => r.value)
    .filter((leg): leg is ParallelDialLeg => Boolean(leg));

  const placed = legs.filter((leg) => leg.telnyx_call_id);
  if (full && placed.length === 0) {
    // As if this round never happened: these people are still to be called.
    await supabase.from('parallel_dial_legs').delete().eq('session_id', session.id).eq('batch_number', batchNumber);
    await supabase.from('parallel_dial_sessions').update({ status: 'active' }).eq('id', session.id).eq('status', 'dialing');
    throw new LinesFullError();
  }
  await supabase
    .from('parallel_dial_sessions')
    .update({
      total_batches: batchNumber,
      total_dialed: session.total_dialed + placed.length,
      updated_at: new Date().toISOString(),
    })
    .eq('id', session.id);
  // None of the calls could be placed.
  if (placed.length === 0) {
    await supabase.from('parallel_dial_sessions').update({ status: 'active' }).eq('id', session.id).eq('status', 'dialing');
  } else {
    const { data: now } = await supabase.from('parallel_dial_sessions').select('status').eq('id', session.id).maybeSingle();
    // Paused or stopped while the calls were going out.
    if (now?.status === 'paused' || now?.status === 'ended') await cancelRingingLegs(supabase, session.id);
    // All of them ended before the last one was out.
    else await releaseSessionIfIdle(supabase, session.id);
  }

  return { legs, leads, full };
}

export async function cancelRingingLegs(
  supabase: SupabaseClient,
  sessionId: string,
  exceptLegId?: string,
): Promise<void> {
  let query = supabase
    .from('parallel_dial_legs')
    .select('id, telnyx_call_id, status')
    .eq('session_id', sessionId)
    // Whoever is on the user's line stays: that is a conversation, not a ringing phone.
    .eq('is_winner', false)
    .in('status', ['dialing', 'ringing', 'answered']);

  if (exceptLegId) query = query.neq('id', exceptLegId);

  const { data: legs } = await query;
  if (!legs?.length) return;

  const provider = getTelephonyProvider();

  await Promise.allSettled(
    legs.map(async (leg) => {
      if (leg.telnyx_call_id) {
        try {
          await provider.hangupCall(leg.telnyx_call_id);
        } catch (err) {
          console.error('[PARALLEL] hangup failed:', leg.telnyx_call_id, err);
        }
      }
      await supabase
        .from('parallel_dial_legs')
        .update({
          status: 'canceled',
          updated_at: new Date().toISOString(),
        })
        .eq('id', leg.id);
    }),
  );
}
