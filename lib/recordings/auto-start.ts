import type { SupabaseClient } from '@supabase/supabase-js';
import { getTelephonyProvider } from '@/lib/telephony';
import { resolveRecordableControlId, speakOnCall, startMediaForkRecording } from '@/lib/telephony/telnyx/recording';
import { getAreaInfo } from '@/lib/utils/timezone';
import {
  RECORDING_NOTICE_TEXT,
  parseRecordingConsentMode,
  planRecording,
  type RecordingConsentMode,
} from '@/lib/compliance/dial-rules';

export interface AutoStartRecordingCallRow {
  id: string;
  user_id: string;
  telnyx_call_id?: string | null;
  telnyx_webrtc_leg_id?: string | null;
  recording_status?: string | null;
  was_recorded?: boolean | null;
  direction?: string | null;
  to_number?: string | null;
  from_number?: string | null;
}

/**
 * Read recording_mode + recording_consent_mode. Falls back to recording_mode
 * only when the consent column doesn't exist yet (migration not run) → 'off'.
 */
async function loadRecordingSettings(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ recordingMode: string; consentMode: RecordingConsentMode }> {
  const full = await supabase
    .from('user_settings')
    .select('recording_mode, recording_consent_mode')
    .eq('user_id', userId)
    .maybeSingle();
  if (!full.error) {
    return {
      recordingMode: (full.data?.recording_mode as string | null) ?? 'manual',
      consentMode: parseRecordingConsentMode(full.data?.recording_consent_mode),
    };
  }
  const legacy = await supabase
    .from('user_settings')
    .select('recording_mode')
    .eq('user_id', userId)
    .maybeSingle();
  return {
    recordingMode: (legacy.data?.recording_mode as string | null) ?? 'manual',
    consentMode: 'off',
  };
}

/** The prospect's number: callee on outbound, caller on inbound. */
async function resolveRemoteNumber(
  supabase: SupabaseClient,
  callRow: AutoStartRecordingCallRow,
): Promise<string | null> {
  let row: Pick<AutoStartRecordingCallRow, 'direction' | 'to_number' | 'from_number'> = callRow;
  if (callRow.direction === undefined || (callRow.to_number === undefined && callRow.from_number === undefined)) {
    const { data } = await supabase
      .from('calls')
      .select('direction, to_number, from_number')
      .eq('id', callRow.id)
      .maybeSingle();
    if (data) row = data;
  }
  return (row.direction === 'inbound' ? row.from_number : row.to_number) ?? null;
}

/**
 * Recording-consent decision for a call (no side effects).
 * Exported for the manual record route.
 */
export async function resolveRecordingConsent(
  supabase: SupabaseClient,
  callRow: AutoStartRecordingCallRow,
): Promise<{ recordingMode: string; consentMode: RecordingConsentMode; record: boolean; announce: boolean; state: string | null }> {
  const { recordingMode, consentMode } = await loadRecordingSettings(supabase, callRow.user_id);
  const remote = consentMode === 'off' ? null : await resolveRemoteNumber(supabase, callRow);
  const state = remote ? getAreaInfo(remote)?.state ?? null : null;
  const plan = planRecording(consentMode, state);
  return { recordingMode, consentMode, state, ...plan };
}

/**
 * Start media-fork recording when user settings allow it.
 * Idempotent while `recording_status=recording` on the same call row.
 */
export async function maybeAutoStartRecording(
  supabase: SupabaseClient,
  callRow: AutoStartRecordingCallRow,
  webhookControlId: string,
): Promise<boolean> {
  if (callRow.recording_status === 'recording') {
    return true;
  }

  const consent = await resolveRecordingConsent(supabase, callRow);
  // Auto-start only in "always" mode; "manual" records from the in-call button.
  if (consent.recordingMode !== 'always') {
    return false;
  }
  if (!consent.record) {
    // no_record_all_party_states: remote party is in an all-party-consent state.
    console.log('[REC-A] Skipping recording (all-party consent state) | call:', callRow.id, '| state:', consent.state);
    return false;
  }

  const controlId = resolveRecordableControlId(callRow, webhookControlId);
  if (!controlId) {
    console.warn('[REC-A] No recordable call control id for call:', callRow.id);
    return false;
  }

  const provider = getTelephonyProvider();
  if (!provider.isConfigured()) {
    console.warn('[REC-A] Voice provider not configured — skip recording for call:', callRow.id);
    return false;
  }

  if (consent.announce) {
    // Consent notice on the answered prospect leg, before recording starts.
    await speakOnCall(controlId, RECORDING_NOTICE_TEXT);
  }

  try {
    // Pass the webhook's service client so recording_status is really marked
    // (the provider's cookie client has no session inside a webhook).
    const started = await startMediaForkRecording(controlId, callRow.id, supabase);
    if (!started) throw new Error('record_start rejected');
    console.log('[REC-A] Recording started | call:', callRow.id, '| control:', controlId);
    return true;
  } catch (err) {
    console.error('[REC-A] startRecording failed | call:', callRow.id, err);
    return false;
  }
}
