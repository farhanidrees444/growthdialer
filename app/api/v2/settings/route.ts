import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { toE164 } from '@/lib/phone';
import { deskUseOf, receptionistAccess, type DeskAccess } from '@/lib/v2/receptionist-server';
import { MAX_BUSINESS, MAX_NOTES, clean, type DeskUse } from '@/lib/v2/receptionist';
import { RECORDING_CONSENT_MODES, parseRecordingConsentMode } from '@/lib/compliance/dial-rules';

type Row = Record<string, unknown> | null;

function shape(row: Row, access: 'open' | 'locked', use: DeskUse | null) {
  const forward = typeof row?.inbound_forward_number === 'string' ? row.inbound_forward_number.trim() : '';
  const ring = Number(row?.inbound_ring_seconds);
  return {
    noiseCancellation: row?.noise_cancellation === true,
    forwardNumber: forward || null,
    recordCalls: row?.recording_mode === 'always',
    // null = this account's database cannot store the choice yet.
    recordingNotice: row && 'recording_consent_mode' in row ? parseRecordingConsentMode(row.recording_consent_mode) : null,
    ringSeconds: Number.isFinite(ring) && ring >= 10 ? Math.min(60, ring) : 25,
    missedCallEmail: row?.missed_call_notify !== false,
    // null = its database cannot store it yet.
    // `locked` = the account's plan does not include it; the page then shows which plans do.
    receptionist: access === 'locked' ? { on: false, business: '', notes: '', locked: true }
      : access === 'open' && (!row || 'receptionist_enabled' in row)
      ? { on: row?.receptionist_enabled === true, business: clean(row?.receptionist_business, MAX_BUSINESS), notes: typeof row?.receptionist_notes === 'string' ? row.receptionist_notes.slice(0, MAX_NOTES) : '', use }
      : null,
    available: true,
  };
}

const minutesOf = (supabase: Awaited<ReturnType<typeof createClient>>, userId: string, desk: DeskAccess) =>
  (desk.access === 'open' ? deskUseOf(supabase, userId, desk.minutes).catch((err) => { console.warn('[v2/settings] receptionist minutes skipped:', err instanceof Error ? err.message : err); return null; }) : Promise.resolve(null));

/** Version 2 settings: calling, recording and alerts. */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { data, error } = await supabase.from('user_settings').select('*').eq('user_id', user.id).maybeSingle();
  if (error) {
    console.error('[v2/settings] load failed:', error.message);
    return NextResponse.json({ error: 'Could not load your settings' }, { status: 500 });
  }
  const desk = await receptionistAccess(supabase, user.id);
  return NextResponse.json(shape(data as Row, desk.access, await minutesOf(supabase, user.id, desk)));
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const patch: Record<string, unknown> = {};

  if (typeof body.noiseCancellation === 'boolean') patch.noise_cancellation = body.noiseCancellation;
  if (typeof body.recordCalls === 'boolean') patch.recording_mode = body.recordCalls ? 'always' : 'manual';
  if (typeof body.missedCallEmail === 'boolean') patch.missed_call_notify = body.missedCallEmail;

  const desk = await receptionistAccess(supabase, user.id);
  if (desk.access === 'open') {
    if (typeof body.receptionistBusiness === 'string') patch.receptionist_business = clean(body.receptionistBusiness, MAX_BUSINESS) || null;
    if (typeof body.receptionistNotes === 'string') patch.receptionist_notes = body.receptionistNotes.trim().slice(0, MAX_NOTES) || null;
    if (typeof body.receptionistOn === 'boolean') {
      if (body.receptionistOn && !clean(body.receptionistBusiness ?? '', MAX_BUSINESS)) {
        const { data: now } = await supabase.from('user_settings').select('*').eq('user_id', user.id).maybeSingle();
        if (!clean((now as Row)?.receptionist_business, MAX_BUSINESS)) return NextResponse.json({ error: 'Add your business name first, so callers hear who they reached.' }, { status: 400 });
      }
      patch.receptionist_enabled = body.receptionistOn;
    }
  }

  if ('recordingNotice' in body) {
    if (!(RECORDING_CONSENT_MODES as readonly string[]).includes(String(body.recordingNotice))) {
      return NextResponse.json({ error: 'Choose one of the listed options.' }, { status: 400 });
    }
    patch.recording_consent_mode = body.recordingNotice;
  }

  if ('ringSeconds' in body) {
    const seconds = Number(body.ringSeconds);
    if (!Number.isFinite(seconds) || seconds < 10 || seconds > 60) {
      return NextResponse.json({ error: 'Choose between 10 and 60 seconds.' }, { status: 400 });
    }
    patch.inbound_ring_seconds = Math.round(seconds);
  }

  if ('forwardNumber' in body) {
    if (body.forwardNumber === null || body.forwardNumber === '') {
      patch.inbound_forward_number = null;
    } else {
      const number = typeof body.forwardNumber === 'string' ? toE164(body.forwardNumber) : null;
      if (!number) {
        return NextResponse.json({ error: 'Enter the full number with country code, for example +1 555 123 4567.' }, { status: 400 });
      }
      // Forwarding to one of your own business numbers would loop the call.
      const { data: own } = await supabase
        .from('purchased_numbers')
        .select('id')
        .eq('user_id', user.id)
        .eq('phone_number', number)
        .neq('status', 'released')
        .limit(1)
        .maybeSingle();
      if (own) {
        return NextResponse.json({ error: 'This is one of your business numbers. Enter your mobile or desk phone instead.' }, { status: 400 });
      }
      patch.inbound_forward_number = number;
    }
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: 'Nothing to save' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('user_settings')
    .upsert({ user_id: user.id, ...patch }, { onConflict: 'user_id' })
    .select('*')
    .maybeSingle();
  if (error) {
    console.error('[v2/settings] save failed:', error.message);
    return NextResponse.json({ error: 'Could not save this setting' }, { status: 500 });
  }
  return NextResponse.json(shape(data as Row, desk.access, await minutesOf(supabase, user.id, desk)));
}
