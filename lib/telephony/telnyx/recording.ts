import type { SupabaseClient } from '@supabase/supabase-js';
import { telephonyRequest } from '@/lib/telephony/telnyx/http';

export type CallRecordingFormat = 'mp3' | 'wav';
export type CallRecordingChannels = 'single' | 'dual';

export interface StartRecordingOptions {
  format?: CallRecordingFormat;
  channels?: CallRecordingChannels;
  playBeep?: boolean;
  /** Stop by itself after this many seconds. */
  maxSeconds?: number;
  /** Stop by itself after this many seconds of silence. */
  silenceSeconds?: number;
}

export interface RecordableCallLegs {
  telnyx_call_id?: string | null;
  telnyx_webrtc_leg_id?: string | null;
}

/** Pick the leg that carries both parties (PSTN/prospect) over internal WebRTC bridge legs. */
export function resolveRecordableControlId(
  call: RecordableCallLegs,
  webhookControlId?: string | null,
): string | null {
  const pstn = call.telnyx_call_id?.trim() || null;
  const webrtc = call.telnyx_webrtc_leg_id?.trim() || null;
  const webhook = webhookControlId?.trim() || null;

  if (webhook && pstn && webrtc && webhook === webrtc && pstn !== webrtc) {
    return pstn;
  }

  return pstn ?? webhook ?? webrtc ?? null;
}

export async function startCallRecording(
  callControlId: string,
  options: StartRecordingOptions = {},
): Promise<boolean> {
  const { format = 'mp3', channels = 'dual', playBeep = false, maxSeconds, silenceSeconds } = options;

  try {
    await telephonyRequest(
      `/calls/${encodeURIComponent(callControlId)}/actions/record_start`,
      {
        method: 'POST',
        body: JSON.stringify({
          format,
          channels,
          play_beep: playBeep,
          ...(maxSeconds ? { max_length: maxSeconds } : {}),
          ...(silenceSeconds ? { timeout_secs: silenceSeconds } : {}),
        }),
      },
    );
    return true;
  } catch (err) {
    console.error('[REC] record_start failed:', callControlId, err);
    return false;
  }
}

export async function stopCallRecording(callControlId: string): Promise<void> {
  await telephonyRequest(
    `/calls/${encodeURIComponent(callControlId)}/actions/record_stop`,
    { method: 'POST', body: JSON.stringify({}) },
  );
}

export async function markCallRecordingStarted(
  supabase: SupabaseClient,
  dbCallId: string,
): Promise<void> {
  await supabase
    .from('calls')
    .update({
      was_recorded: true,
      recording_status: 'recording',
      updated_at: new Date().toISOString(),
    })
    .eq('id', dbCallId);
}

/** Media-fork recording via Call Control `record_start` (dual-channel by default). */
export async function startMediaForkRecording(
  callControlId: string,
  dbCallId: string,
  supabase?: SupabaseClient | null,
  options?: StartRecordingOptions,
): Promise<boolean> {
  const started = await startCallRecording(callControlId, options);
  if (!started) return false;

  if (supabase) {
    await markCallRecordingStarted(supabase, dbCallId);
  }
  return true;
}

/**
 * Speak the recording notice so that the other person hears it, not only the caller's own side.
 * By default the service speaks to the leg it is told about, and on calls made in the browser
 * that leg is our user. Before the two sides are joined there is only one leg, so that is the fallback.
 */
export async function speakOnCall(callControlId: string, text: string): Promise<boolean> {
  for (const legs of ['both', 'self'] as const) {
    try {
      await telephonyRequest(
        `/calls/${encodeURIComponent(callControlId)}/actions/speak`,
        {
          method: 'POST',
          body: JSON.stringify({ payload: text, voice: 'female', language: 'en-US', target_legs: legs }),
        },
      );
      console.log('[REC] notice spoken | legs:', legs);
      return true;
    } catch (err) {
      console.error('[REC] speak notice failed:', legs, callControlId, err);
    }
  }
  return false;
}
