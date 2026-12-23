/** Starting live words and passing them to the user's screen. Internal only. */
import { createServiceClient } from '@/lib/supabase/service';
import { insideVoice, readWords } from '@/lib/v2/live-words';

/** Live words cost money per minute: on for the owner's account first, or whoever the server settings name. */
const FIRST_USERS = '03bbeb3b-0447-4db4-8fde-7a8afaac4a3f';
export function liveWordsOn(userId: string): boolean {
  const allowed = (process.env.LIVE_WORDS_USER_IDS || FIRST_USERS).split(',').map((s) => s.trim());
  return allowed.includes('all') || allowed.includes(userId);
}

/** The call id is a random id only its owner can read, so the channel name is not guessable. */
export const wordsChannel = (callId: string) => `words:${callId}`;

const calls = new Map<string, { id: string; inside: 'you' | 'them' }>();

/** One transcription event → the open screen of that call. Nothing is written down. */
export async function passWordsOn(controlId: string | null, event: Record<string, unknown>): Promise<void> {
  const service = createServiceClient();
  if (!service || !controlId) return;
  let call = calls.get(controlId);
  if (!call) {
    const { data } = await service.from('calls').select('id, direction, telnyx_webrtc_leg_id').eq('telnyx_call_id', controlId).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!data) { console.warn('[live-words] no call for this line'); return; }
    call = { id: data.id as string, inside: insideVoice(data as never) };
    if (calls.size > 500) calls.clear();
    calls.set(controlId, call);
  }
  const data = event.data as Record<string, unknown> | undefined;
  const at = Date.parse(String(data?.occurred_at ?? '')) || Date.now();
  const word = readWords(data?.payload, call.inside, at);
  if (!word) return;
  const channel = service.channel(wordsChannel(call.id));
  try {
    const sent = await channel.send({ type: 'broadcast', event: 'words', payload: word });
    if (sent !== 'ok') console.error('[live-words] not passed on:', sent);
  } finally {
    await service.removeChannel(channel);
  }
}
