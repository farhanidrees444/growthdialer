import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { planOf } from '@/lib/v2/plan-server';
import { trialCallSeconds } from '@/lib/v2/trial';
import { writePermit } from '@/lib/v2/call-permit';
import { normalizePhone } from '@/lib/phone';
import { normalizeE164 } from '@/lib/inbound/phone';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import { hasPermission } from '@/lib/auth/permissions';
import { assertUserCanPlaceCalls } from '@/lib/billing/workspace-billing-gate';
import { apiUnauthorized, parseJsonBody } from '@/lib/api/errors';
import { dialRequestSchema } from '@/lib/validations';
import { resolveCallerIdForLead } from '@/lib/dialer/resolve-caller-id';
import { getTelephonyProvider } from '@/lib/telephony';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { checkDialAllowed } from '@/lib/compliance/dial-guard';
import { CALLER_ID_CAP_MESSAGE, CALLER_ID_CAP_REASON } from '@/lib/dialer/caller-id-caps';

export async function POST(request: NextRequest) {
  try {
    const provider = getTelephonyProvider();
    if (!provider.isConfigured()) {
      return NextResponse.json({ error: 'Voice service is not configured' }, { status: 503 });
    }

    const supabase = await createClient();
    const { data: { user: authUser } } = await supabase.auth.getUser();
    const userId = authUser?.id;
    if (!userId) {
      return apiUnauthorized();
    }
    const rateLimited = await enforceRateLimit(request, 'callDial', userId);
    if (rateLimited) return rateLimited;

    const rawBody = await request.json();
    const parsed = parseJsonBody(rawBody, dialRequestSchema);
    if (!parsed.ok) return parsed.response;
    const { to, lead_id, call_control_id, preflight } = parsed.data;

    const e164 = normalizePhone(to) ?? normalizeE164(to);
    if (!e164) {
      return NextResponse.json({ error: 'Phone number format is invalid', code: 'DIAL_BLOCKED', reason: 'bad_number' }, { status: 400 });
    }

    const access = await requireWorkspaceFromRequest(request, supabase, userId, { body: rawBody });
    if (isWorkspaceError(access)) return access;

    if (!hasPermission(access.role, 'MAKE_CALLS')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const billingBlock = await assertUserCanPlaceCalls(supabase, userId, authUser ?? undefined, e164);
    if (billingBlock) return billingBlock;

    // Compliance guard (DNC + 8am–9pm destination-local calling window).
    // Runs before registration so it works both as a preflight
    // (`preflight: true`, before the browser places the call) and as a
    // backstop on registration: if a call leg already exists we hang it up.
    const guard = await checkDialAllowed(supabase, {
      userId,
      phone: e164,
      leadId: lead_id ?? null,
    });
    if (!guard.allowed) {
      if (call_control_id) {
        // Only tear down a leg that isn't someone else's call.
        const { data: legRow } = await supabase
          .from('calls')
          .select('user_id')
          .eq('telnyx_call_id', call_control_id)
          .maybeSingle();
        if (!legRow || legRow.user_id === userId) {
          await provider.hangupCall(call_control_id).catch((err) => {
            console.error('[dial] guard hangup failed:', call_control_id, err);
          });
        }
      }
      return NextResponse.json(
        { error: guard.message, code: 'DIAL_BLOCKED', reason: guard.reason },
        { status: 403 },
      );
    }
    if (preflight) {
      // Calling your own business number only rings yourself and ends in your own voicemail, at a cost.
      const { data: own } = await supabase
        .from('purchased_numbers').select('id')
        .eq('user_id', userId).eq('phone_number', e164).neq('status', 'released')
        .limit(1).maybeSingle();
      if (own) {
        return NextResponse.json(
          { error: 'This is your own business number. Call it from another phone to test it.', code: 'DIAL_BLOCKED', reason: 'own_number' },
          { status: 403 },
        );
      }
      // Caller-ID reputation: pick a number under today's cap (local presence
      // first, fewest calls today among equals) and hand it to the browser.
      const leadPhone = lead_id ? await fetchLeadPhone(supabase, userId, lead_id) : null;
      const caller = await resolveCallerIdForLead(supabase, userId, leadPhone ?? e164);
      if (caller.allCapped) {
        return NextResponse.json(
          { error: CALLER_ID_CAP_MESSAGE, code: 'DIAL_BLOCKED', reason: CALLER_ID_CAP_REASON },
          { status: 429 },
        );
      }
      if (caller.fromNumber === e164) {
        return NextResponse.json(
          { error: 'This is the number you call from. Call another phone to test it.', code: 'DIAL_BLOCKED', reason: 'own_number' },
          { status: 403 },
        );
      }
      const { trial } = await planOf(supabase, userId);
      if (caller.fromNumber) {
        // The voice service's report of this call is checked against the permit; without one the call is ended.
        const service = createServiceClient();
        if (!service || !(await writePermit(service, { userId, from: normalizeE164(caller.fromNumber) ?? caller.fromNumber, to: e164 }))) {
          return NextResponse.json({ error: 'We could not start this call. Try again.' }, { status: 503 });
        }
      }
      return NextResponse.json({
        allowed: true,
        to: e164,
        from_number: caller.fromNumber || null,
        max_seconds: trial ? trialCallSeconds(trial) : null,
        match_label: caller.fromNumber ? caller.matchLabel : null,
      });
    }

    if (!call_control_id) {
      return NextResponse.json(
        { error: 'Place calls from the browser dialer — voice session id is required.' },
        { status: 422 },
      );
    }

    const leadPhone = lead_id ? await fetchLeadPhone(supabase, userId, lead_id) : null;

    const { fromNumber, allCapped } = await resolveCallerIdForLead(
      supabase,
      userId,
      leadPhone ?? to,
      { excludeCallControlId: call_control_id },
    );
    if (allCapped) {
      // Backstop for clients that skipped preflight: tear down our own leg.
      const { data: legRow } = await supabase
        .from('calls')
        .select('user_id')
        .eq('telnyx_call_id', call_control_id)
        .maybeSingle();
      if (!legRow || legRow.user_id === userId) {
        await provider.hangupCall(call_control_id).catch((err) => {
          console.error('[dial] cap hangup failed:', call_control_id, err);
        });
      }
      return NextResponse.json(
        { error: CALLER_ID_CAP_MESSAGE, code: 'DIAL_BLOCKED', reason: CALLER_ID_CAP_REASON },
        { status: 429 },
      );
    }
    if (!fromNumber) {
      return NextResponse.json(
        { error: 'No active caller ID — extend or add a number in My Numbers.' },
        { status: 422 },
      );
    }

    const nowIso = new Date().toISOString();
    const row = {
      user_id: userId,
      lead_id: lead_id ?? null,
      direction: 'outbound' as const,
      to_number: e164,
      from_number: fromNumber,
      telnyx_call_id: call_control_id,
      status: 'initiated',
      started_at: nowIso,
      created_at: nowIso,
    };

    // The voice service's own call event can arrive first and create the row
    // under its own call id. Adopt that row instead of writing a second one.
    const { data: serverRow } = await supabase
      .from('calls')
      .select('id')
      .eq('user_id', userId)
      .eq('direction', 'outbound')
      .eq('to_number', e164)
      .neq('telnyx_call_id', call_control_id)
      .is('lead_id', null)
      .is('telnyx_webrtc_leg_id', null)
      .gte('started_at', new Date(Date.now() - 60_000).toISOString())
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (serverRow?.id) {
      await supabase
        .from('calls')
        .update({ lead_id: lead_id ?? null, telnyx_webrtc_leg_id: call_control_id })
        .eq('id', serverRow.id);
      return NextResponse.json({ call_control_id, db_id: serverRow.id, to: e164, status: 'initiated' });
    }

    const { data: insertedRow, error: insertError } = await supabase
      .from('calls')
      .insert(row)
      .select('id')
      .single();

    let dbId: string | null = insertedRow?.id ?? null;

    if (insertError) {
      const { data: existing } = await supabase
        .from('calls')
        .select('id, user_id, workspace_id')
        .eq('telnyx_call_id', call_control_id)
        .maybeSingle();

      if (existing?.id) {
        const { data: repaired } = await supabase
          .from('calls')
          .update({
            user_id: existing.user_id ?? userId,
            lead_id: lead_id ?? null,
            direction: 'outbound',
            to_number: e164,
            from_number: fromNumber,
            status: 'initiated',
            started_at: nowIso,
          })
          .eq('id', existing.id)
          .select('id')
          .single();
        dbId = repaired?.id ?? existing.id;
      } else {
        console.error('[dial] insert error:', insertError);
      }
    }

    // Both sides can write the call in the same instant. Give the voice service's event a moment,
    // then keep its row (it carries the real call id) and drop ours, so one call stays one entry.
    if (dbId && !insertError && !call_control_id.startsWith('v3:')) {
      await new Promise((resolve) => setTimeout(resolve, 900));
      const { data: twin } = await supabase
        .from('calls')
        .select('id, lead_id')
        .eq('user_id', userId)
        .eq('direction', 'outbound')
        .eq('to_number', e164)
        .like('telnyx_call_id', 'v3:%')
        .is('telnyx_webrtc_leg_id', null)
        .neq('id', dbId)
        .gte('started_at', new Date(Date.now() - 15_000).toISOString())
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (twin?.id) {
        const { data: kept } = await supabase
          .from('calls')
          .update({ lead_id: lead_id ?? twin.lead_id ?? null, telnyx_webrtc_leg_id: call_control_id })
          .eq('id', twin.id)
          .is('telnyx_webrtc_leg_id', null)
          .select('id');
        if (kept?.length) {
          // Ours is only a second copy if the event did not adopt it in the meantime.
          await supabase.from('calls').delete().eq('id', dbId).eq('telnyx_call_id', call_control_id);
          dbId = twin.id as string;
        }
      }
    }

    return NextResponse.json({ call_control_id, db_id: dbId, to: e164, status: 'initiated' });
  } catch (error) {
    console.error('[dial] error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Call could not be connected' },
      { status: 500 },
    );
  }
}

async function fetchLeadPhone(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  leadId: string,
): Promise<string | null> {
  const { data: leadRow } = await supabase
    .from('leads')
    .select('phone')
    .eq('id', leadId)
    .eq('user_id', userId)
    .maybeSingle();
  return (leadRow?.phone as string | null | undefined) ?? null;
}
