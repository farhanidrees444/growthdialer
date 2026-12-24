/** Starting live words and passing them to the user's screen. Internal only. */
import { createServiceClient } from '@/lib/supabase/service';
import { machineIn } from '@/lib/v2/greeting';
import { insideVoice, readWords } from '@/lib/v2/live-words';

/** Live words cost money per minute: on for the owner's account first, or whoever the server settings name. */
const FIRST_USERS = '03bbeb3b-0447-4db4-8fde-7a8afaac4a3f';
export function liveWordsOn(userId: string): boolean {
  const allowed = (process.env.LIVE_WORDS_USER_IDS || FIRST_USERS).split(',').map((s) => s.trim());
  return allowed.includes('all') || allowed.includes(userId);
}

/** The call id is a random id only its owner can read, so the channel name is not guessable. */
export const wordsChannel = (callId: string) => `words:${callId}`;

const calls = new Map<string, { id: string; inside: 'you' | 'them'; made: boolean; answeredAt: number | null }>();
/** A greeting comes at the start of a call. */
const GREETING_WITHIN = 45_000;

/** One transcription event → the open screen of that call. The words are not written down, only that a voicemail picked up. */
export async function passWordsOn(controlId: string | null, event: Record<string, unknown>): Promise<void> {
  const service = createServiceClient();
  if (!service || !controlId) return;
  let call = calls.get(controlId);
  if (!call) {
    const { data } = await service.from('calls').select('id, direction, answered_at, telnyx_webrtc_leg_id').eq('telnyx_call_id', controlId).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!data) { console.warn('[live-words] no call for this line'); return; }
    call = { id: data.id as string, inside: insideVoice(data as never), made: data.direction !== 'inbound', answeredAt: data.answered_at ? Date.parse(data.answered_at as string) : null };
    if (calls.size > 500) calls.clear();
    calls.set(controlId, call);
  }
  const data = event.data as Record<string, unknown> | undefined;
  const at = Date.parse(String(data?.occurred_at ?? '')) || Date.now();
  const word = readWords(data?.payload, call.inside, at);
  if (!word) return;
  // So reports do not count a voicemail as a person who picked up. A result the user picks replaces it.
  if (call.made && word.who !== 'you' && at - (call.answeredAt ?? at) < GREETING_WITHIN && machineIn(word.text) === 'voicemail') {
    const { error } = await service.from('calls').update({ disposition: 'got_voicemail' }).eq('id', call.id).is('disposition', null);
    if (error) console.error('[live-words] voicemail not saved:', error.message);
  }
  const channel = service.channel(wordsChannel(call.id));
  try {
    const sent = await channel.send({ type: 'broadcast', event: 'words', payload: word });
    if (sent !== 'ok') console.error('[live-words] not passed on:', sent);
  } finally {
    await service.removeChannel(channel);
  }
}
