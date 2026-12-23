/** Words of a live call, shown on screen while people talk. They are passed on, never stored. */
export interface Word { who: 'you' | 'them' | null; text: string; at: number }

const NOTICE = /^\W*this call may be recorded for quality purposes\W*$/i;

/**
 * Whose voice the "inbound" side of the transcribed line carries.
 * A call placed in the browser is followed on our user's own line. Incoming calls, and calls the
 * server placed and then joined to the user, are followed on the other person's line.
 */
export function insideVoice(call: { direction: string | null; telnyx_webrtc_leg_id: string | null }): 'you' | 'them' {
  if (call.direction === 'inbound') return 'them';
  return (call.telnyx_webrtc_leg_id ?? '').startsWith('v3:') ? 'them' : 'you';
}

/** One event from the voice service as a line of words, or null when there is nothing to show. */
export function readWords(payload: unknown, inside: 'you' | 'them', at: number): Word | null {
  const data = (payload as { transcription_data?: Record<string, unknown> } | null)?.transcription_data;
  const text = typeof data?.transcript === 'string' ? data.transcript.trim() : '';
  if (!text || data?.is_final === false || NOTICE.test(text)) return null;
  const track = data?.transcription_track;
  const other = inside === 'you' ? 'them' : 'you';
  return { who: track === 'inbound' ? inside : track === 'outbound' ? other : null, text, at };
}

/** Adds a line, joining it to the last one when the same person simply kept talking. */
export function addWords(list: Word[], next: Word): Word[] {
  const last = list[list.length - 1];
  if (last && last.who === next.who && next.at - last.at < 4000 && last.text.length + next.text.length < 220) {
    return [...list.slice(0, -1), { ...last, text: `${last.text} ${next.text}`, at: next.at }];
  }
  return [...list, next].slice(-200);
}
