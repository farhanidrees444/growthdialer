/**
 * Version 2 call engine: one small state machine for the browser phone.
 * Pure (no browser or SDK imports) so every transition is unit tested.
 *
 *   line:  offline → connecting → ready   (and back on a dropped socket)
 *   call:  none → ringing (incoming) | dialing (outgoing) → active ⇄ held → ended → none
 */

export type LineState = 'offline' | 'connecting' | 'ready';
export type CallPhase = 'ringing' | 'dialing' | 'active' | 'held' | 'ended';
export type EndReason =
  | 'completed' | 'declined' | 'missed' | 'no_answer' | 'busy' | 'failed' | 'cancelled'
  /** On the open line of a round: a machine picked up, or they left before it was clear who it was. */
  | 'voicemail' | 'gone';

export interface EngineCall {
  id: string;
  direction: 'incoming' | 'outgoing';
  number: string;
  name: string | null;
  phase: CallPhase;
  startedAt: number;
  answeredAt: number | null;
  endedAt: number | null;
  muted: boolean;
  endReason: EndReason | null;
}

export interface EngineState {
  line: LineState;
  lineError: string | null;
  call: EngineCall | null;
}

export const INITIAL_STATE: EngineState = { line: 'offline', lineError: null, call: null };

export type EngineEvent =
  | { type: 'LINE_CONNECTING' }
  | { type: 'LINE_READY' }
  | { type: 'LINE_LOST'; error?: string }
  | { type: 'INCOMING'; id: string; number: string; name?: string | null; at: number }
  | { type: 'DIAL'; id: string; number: string; name?: string | null; at: number }
  | { type: 'CALL_ID'; from: string; to: string }
  | { type: 'ANSWERED'; id: string; at: number }
  | { type: 'HELD'; id: string }
  | { type: 'RESUMED'; id: string }
  | { type: 'MUTED'; id: string; muted: boolean }
  | { type: 'ENDED'; id: string; at: number; reason?: EndReason }
  | { type: 'CLEAR' };

/** Why a call ended, when the voice service did not say. */
export function defaultEndReason(call: EngineCall, localAction: 'decline' | 'hangup' | null): EndReason {
  if (call.answeredAt) return 'completed';
  if (call.direction === 'incoming') return localAction === 'decline' ? 'declined' : 'missed';
  return localAction === 'hangup' ? 'cancelled' : 'no_answer';
}

/** Map a hang-up cause from the voice service to a reason. */
export function reasonFromCause(cause: string | undefined, call: EngineCall): EndReason | null {
  if (call.answeredAt) return 'completed';
  switch ((cause ?? '').toUpperCase()) {
    case 'USER_BUSY': return 'busy';
    case 'CALL_REJECTED': return call.direction === 'incoming' ? 'declined' : 'busy';
    case 'NO_ANSWER':
    case 'NO_USER_RESPONSE':
    case 'ORIGINATOR_CANCEL': return call.direction === 'incoming' ? 'missed' : 'no_answer';
    case 'UNALLOCATED_NUMBER':
    case 'INVALID_NUMBER_FORMAT':
    case 'NETWORK_OUT_OF_ORDER':
    case 'NORMAL_TEMPORARY_FAILURE': return 'failed';
    default: return null;
  }
}

export function reduce(state: EngineState, event: EngineEvent): EngineState {
  const call = state.call;
  const isCurrent = (id: string) => Boolean(call && call.id === id && call.phase !== 'ended');

  switch (event.type) {
    case 'LINE_CONNECTING':
      return state.line === 'ready' ? state : { ...state, line: 'connecting' };
    case 'LINE_READY':
      return { ...state, line: 'ready', lineError: null };
    case 'LINE_LOST':
      return { ...state, line: 'connecting', lineError: event.error ?? null };

    case 'INCOMING':
    case 'DIAL': {
      // One call at a time: a second call never replaces a live one.
      if (call && call.phase !== 'ended') return state;
      return {
        ...state,
        call: {
          id: event.id,
          direction: event.type === 'INCOMING' ? 'incoming' : 'outgoing',
          number: event.number,
          name: event.name ?? null,
          phase: event.type === 'INCOMING' ? 'ringing' : 'dialing',
          startedAt: event.at,
          answeredAt: null,
          endedAt: null,
          muted: false,
          endReason: null,
        },
      };
    }

    case 'CALL_ID':
      return call && call.id === event.from ? { ...state, call: { ...call, id: event.to } } : state;

    case 'ANSWERED':
      if (!isCurrent(event.id) || !call) return state;
      if (call.phase === 'active') return state;
      return { ...state, call: { ...call, phase: 'active', answeredAt: call.answeredAt ?? event.at } };

    case 'HELD':
      return isCurrent(event.id) && call && call.phase === 'active'
        ? { ...state, call: { ...call, phase: 'held' } } : state;

    case 'RESUMED':
      return isCurrent(event.id) && call && call.phase === 'held'
        ? { ...state, call: { ...call, phase: 'active' } } : state;

    case 'MUTED':
      return isCurrent(event.id) && call ? { ...state, call: { ...call, muted: event.muted } } : state;

    case 'ENDED':
      if (!isCurrent(event.id) || !call) return state;
      return {
        ...state,
        call: {
          ...call,
          phase: 'ended',
          endedAt: event.at,
          muted: false,
          endReason: event.reason ?? defaultEndReason(call, null),
        },
      };

    case 'CLEAR':
      return call && call.phase === 'ended' ? { ...state, call: null } : state;

    default:
      return state;
  }
}

export function talkSeconds(call: EngineCall, now: number): number {
  if (!call.answeredAt) return 0;
  return Math.max(0, Math.round(((call.endedAt ?? now) - call.answeredAt) / 1000));
}

const END_TEXT: Record<EndReason, string> = {
  completed: 'Call ended',
  declined: 'Declined',
  missed: 'Missed call',
  no_answer: 'No answer',
  busy: 'Line busy',
  failed: 'Call could not be connected',
  cancelled: 'Call cancelled',
  voicemail: 'Voicemail',
  gone: 'They hung up',
};
export function endText(reason: EndReason | null): string {
  return END_TEXT[reason ?? 'completed'];
}

/** Reconnect delays after the line drops: fast first, then steady. */
export function reconnectDelayMs(attempt: number): number {
  return [1000, 2000, 5000, 10_000][Math.min(attempt, 3)];
}
