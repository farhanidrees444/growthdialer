/**
 * A room for the user's open line, used when a message is left on voicemails.
 *
 * A plain join ends the other call as soon as the two are taken apart. From a room a call can step out and stay open:
 * so the user hears whoever picks up at once, and a voicemail is taken away from them and still gets the message.
 */
import { telnyxCallActionDetailed } from '@/lib/inbound/telnyx-actions';
import { TelephonyHttpError, telephonyRequest } from '@/lib/telephony/telnyx/http';
import { openFor } from '@/lib/v2/first-owners';

/** Not proven on a real call yet: the owner's account first, then `MESSAGE_ROOM_OWNER_IDS=all`. */
export const roomsOn = (userId: string): boolean => openFor(process.env.MESSAGE_ROOM_OWNER_IDS, userId);
/** The room ends by itself after this long, whatever happens. */
const MAX_ROOM_MINUTES = 180;

/** Put the open line in a room of its own. Null when that fails: then the detection decides first, as without a room. */
export async function openRoom(lineId: string, key: string): Promise<string | null> {
  try {
    const made = await telephonyRequest<{ data?: { id?: string } }>('/conferences', {
      method: 'POST',
      signal: AbortSignal.timeout(6000),
      body: JSON.stringify({ call_control_id: lineId, name: `gd-line-${key}`, beep_enabled: 'never', start_conference_on_create: true, duration_minutes: MAX_ROOM_MINUTES }),
    });
    return made.data?.id ?? null;
  } catch (err) {
    console.error('[LINE] no room:', err);
    if (err instanceof TelephonyHttpError) return null;
    // No answer in time: it may have been made all the same, and then the line is in it.
    const found = await telephonyRequest<{ data?: Array<{ id?: string }> }>(`/conferences?filter[name]=${encodeURIComponent(`gd-line-${key}`)}&filter[status]=in_progress`, { signal: AbortSignal.timeout(4000) }).catch(() => null);
    return found?.data?.[0]?.id ?? null;
  }
}

const inRoom = async (room: string, action: 'join' | 'leave', callControlId: string): Promise<boolean> => {
  try {
    await telephonyRequest(`/conferences/${encodeURIComponent(room)}/actions/${action}`, {
      method: 'POST', signal: AbortSignal.timeout(6000), body: JSON.stringify({ call_control_id: callControlId, beep_enabled: 'never' }),
    });
    return true;
  } catch (err) {
    console.error(`[LINE] room ${action} failed:`, err);
    return false;
  }
};

/** Bring a call to the user's line: into its room when it has one, otherwise the two are joined directly. */
export async function bringTogether(line: { id: string; room?: string }, callControlId: string): Promise<boolean> {
  if (line.room) return inRoom(line.room, 'join', callControlId);
  const joined = await telnyxCallActionDetailed(line.id, 'bridge', { call_control_id: callControlId, park_after_unbridge: 'self' });
  if (!joined.ok) console.error('[LINE] join failed:', joined.status, joined.detail);
  return joined.ok;
}

/** The call steps out of the room and stays open, so a message can be left on it. */
export const stepOut = (room: string, callControlId: string): Promise<boolean> => inRoom(room, 'leave', callControlId);
