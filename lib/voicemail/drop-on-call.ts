import type { SupabaseClient } from '@supabase/supabase-js';
import { hangupCallControl, telnyxCallAction } from '@/lib/parallel-dial/agent-bridge';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface SavedMessage { id: string; audio_url: string; duration_seconds: number | null; drop_count: number | null }

/** The user's recorded message, if they made one. */
export async function savedMessage(supabase: SupabaseClient, userId: string): Promise<SavedMessage | null> {
  const { data } = await supabase
    .from('voicemails')
    .select('id, audio_url, duration_seconds, drop_count')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();
  return data?.audio_url ? (data as SavedMessage) : null;
}

/**
 * Play the user's recorded message on a line. Answers with its length in seconds, or null when nothing was played.
 * `legs` is 'both' on a call made in the browser: that line is our user's own, and the other side has to hear it.
 */
export async function playMessage(
  supabase: SupabaseClient,
  userId: string,
  callControlId: string,
  callDbId?: string | null,
  legs: 'self' | 'both' = 'self',
): Promise<number | null> {
  const vm = await savedMessage(supabase, userId);
  if (!vm) return null;

  // Messages recorded in the app are private files: give the voice service a short-lived link.
  let audioUrl = vm.audio_url;
  if (!/^https?:\/\//.test(audioUrl)) {
    const { createServiceClient } = await import('@/lib/supabase/service');
    const storage = (createServiceClient() ?? supabase).storage.from('voicemail-recordings');
    const { data: signed } = await storage.createSignedUrl(audioUrl, 600);
    if (!signed?.signedUrl) {
      console.warn('[VM DROP] Could not sign the voicemail file for user', userId);
      return null;
    }
    audioUrl = signed.signedUrl;
  }

  if (!(await telnyxCallAction(callControlId, 'playback_start', { audio_url: audioUrl, overlay: false, target_legs: legs }))) return null;

  // These have to be awaited: a query that nobody waits for is never sent.
  // The same line can be saved twice, so it is marked by its line id as well.
  const left = { disposition: 'voicemail', updated_at: new Date().toISOString() };
  const done = await Promise.all([
    supabase.from('voicemails').update({ drop_count: (vm.drop_count ?? 0) + 1 }).eq('id', vm.id),
    supabase.from('calls').update(left).eq('telnyx_call_id', callControlId).eq('user_id', userId),
    callDbId ? supabase.from('calls').update(left).eq('id', callDbId).eq('user_id', userId) : null,
  ]);
  for (const r of done) if (r?.error) console.error('[VM DROP] not saved:', r.error.message);
  return Math.max(2, Math.min(45, vm.duration_seconds ?? 20));
}

/** Play the message to the end, then hang up. Must be awaited, or the line stays open. */
export async function playMessageAndHangup(
  supabase: SupabaseClient,
  userId: string,
  callControlId: string,
  callDbId?: string | null,
): Promise<void> {
  const seconds = await playMessage(supabase, userId, callControlId, callDbId);
  if (seconds !== null) await wait((seconds + 1.5) * 1000);
  await hangupCallControl(callControlId);
}
