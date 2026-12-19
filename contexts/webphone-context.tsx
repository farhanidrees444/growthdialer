'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { isSamplePhone } from '@/lib/compliance/dial-rules';
import type { VoiceSdkCall } from '@/lib/voice/telnyx-call-shim';

type Call = VoiceSdkCall;
import {
  attachPeerConnectionMonitor,
  getCallPeerConnection,
} from '@/lib/voice/peer-monitor';
import { resumeVoiceAudioContext, primeVoiceAudioOnUserGesture } from '@/lib/voice/audio-unlock';
import {
  REMOTE_AUDIO_ELEMENT_ID,
  REMOTE_AUDIO_LEGACY_ID,
  bindRemoteStreamToAudio,
  unlockRemoteAudioElement,
} from '@/lib/voice/remote-audio';
import {
  extractCallSidFromSdkCall,
  extractInboundFromNumber,
  extractInboundToNumber,
  isProviderCallId,
} from '@/lib/voice/extract-call-id';
import { useTwilioDevice } from '@/hooks/use-twilio-device';
import { useVoicePresence } from '@/hooks/use-voice-presence';
import { startRingback, stopRingback } from '@/lib/voice/ringback';
import { playInboundRingtone, stopInboundRingtone } from '@/lib/inbound/ringtone';
import { callOrchestrator } from '@/src/calls';
import { eventBus } from '@/src/calls';
import { track } from '@/lib/analytics/client';

export type PhoneStatus = 'idle' | 'initializing' | 'ready' | 'error';
export type WebRTCCallStatus = 'idle' | 'connecting' | 'ringing' | 'active' | 'held' | 'ended';
export type MicPermission = 'unknown' | 'granted' | 'denied';
export type VoiceConnectionQuality = 'excellent' | 'good' | 'degraded' | 'disconnected' | 'unknown';
export type IncomingCallPhase = 'idle' | 'incoming' | 'connecting' | 'active' | 'ended' | 'failed';

export interface IncomingCallUiState {
  phase: IncomingCallPhase;
  fromNumber: string | null;
  toNumber: string | null;
  callId: string | null;
  ringStartedAt: number | null;
  liveStartedAt: number | null;
  error: string | null;
}

const EMPTY_INCOMING_CALL: IncomingCallUiState = {
  phase: 'idle',
  fromNumber: null,
  toNumber: null,
  callId: null,
  ringStartedAt: null,
  liveStartedAt: null,
  error: null,
};

export interface WebPhoneContextValue {
  phoneStatus: PhoneStatus;
  callStatus: WebRTCCallStatus;
  activeCallId: string | null;
  /** True while an outbound dial we initiated is connecting, ringing, or live */
  hasOutboundSession: boolean;
  /** True while an inbound call was accepted and is live in ActiveCallOverlay */
  hasInboundActiveSession: boolean;
  /** True when the browser is ringing for an inbound call (not outbound) */
  isInboundRinging: boolean;
  isMuted: boolean;
  isOnHold: boolean;
  micPermission: MicPermission;
  voiceQuality: VoiceConnectionQuality;
  isReconnecting: boolean;
  audioDeviceLabel: string | null;
  iceConnectionState: string | null;
  makeCall: (destination: string, callerNumber?: string) => void;
  hangup: () => void;
  answerIncomingCall: () => Promise<boolean>;
  toggleMute: () => void;
  toggleHold: () => void;
  sendDTMF: (digit: string) => void;
  reconnect: () => void;
  requestMicPermission: () => Promise<boolean>;
  /** Poll until WebRTC client is ready or timeout (ms). */
  waitForPhoneReady: (timeoutMs?: number) => Promise<boolean>;
  /** Human-readable reason when phoneStatus is error (server config, token, device). */
  voiceError: string | null;
  incomingCall: IncomingCallUiState;
  /** Another tab may have registered the Twilio Device — calls ring there instead. */
  staleTabWarning: boolean;
}

const WebPhoneContext = createContext<WebPhoneContextValue | null>(null);

export function useWebPhone(): WebPhoneContextValue {
  const ctx = useContext(WebPhoneContext);
  if (!ctx) throw new Error('useWebPhone must be used inside WebPhoneProvider');
  return ctx;
}

/**
 * Generate a stable unique ID for a Twilio Call.
 * Twilio's Call class doesn't expose a public `sid` — we use
 * `outboundConnectionId` for outbound calls and a ref-based
 * counter for inbound calls.
 */
let callIdCounter = 0;
function getCallStableId(call: Call): string {
  const sid = extractCallSidFromSdkCall(call);
  if (sid) return sid;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const c = call as any;
  if (c.outboundConnectionId) return c.outboundConnectionId as string;
  if (!c.__gdId) {
    callIdCounter += 1;
    c.__gdId = `call-${callIdCounter}`;
  }
  return c.__gdId as string;
}

function safeWebPhoneSnapshot(call: Call | null): Record<string, unknown> {
  const pc = call ? getCallPeerConnection(call) : null;
  return {
    hasCall: Boolean(call),
    status: call?.status?.() ?? null,
    direction: call?.direction ?? null,
    hasPeerConnection: Boolean(pc),
    iceConnectionState: pc?.iceConnectionState ?? null,
    connectionState: pc?.connectionState ?? null,
    receiverAudioTracks: pc?.getReceivers?.().filter((r) => r.track?.kind === 'audio').length ?? null,
    liveReceiverAudioTracks: pc?.getReceivers?.().filter((r) => r.track?.kind === 'audio' && r.track.readyState === 'live').length ?? null,
  };
}

function hasVerifiedRemoteAudio(call: Call): boolean {
  try {
    const stream = call.getRemoteStream();
    const tracks = stream?.getAudioTracks?.() ?? [];
    if (tracks.some((track) => track.readyState === 'live' && track.enabled)) {
      return true;
    }
  } catch {
    // Fall through to peer connection inspection.
  }

  const pc = getCallPeerConnection(call);
  const receivers = pc?.getReceivers?.() ?? [];
  return receivers.some((receiver) => {
    const track = receiver.track;
    return track?.kind === 'audio' && track.readyState === 'live' && track.enabled;
  });
}

async function waitForVerifiedRemoteAudio(call: Call, timeoutMs = 12_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (hasVerifiedRemoteAudio(call)) return true;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return hasVerifiedRemoteAudio(call);
}

function isIncomingTwilioCall(call: Call, outboundDialActive: boolean): boolean {
  if (outboundDialActive) return false;
  const dir = call.direction?.toLowerCase();
  if (dir === 'incoming' || dir === 'inbound') return true;
  if (dir === 'outgoing' || dir === 'outbound') return false;
  // If no direction, assume incoming (safety default)
  return true;
}

function isLiveIncomingTwilioCall(call: Call, outboundDialActive: boolean): boolean {
  if (!isIncomingTwilioCall(call, outboundDialActive)) return false;
  const status = call.status();
  return ['pending', 'ringing', 'open'].includes(status);
}

function bindRemoteMediaToTwilioCall(call: Call): void {
  try {
    const stream = call.getRemoteStream();
    if (stream) {
      void bindRemoteStreamToAudio(stream);
      return;
    }
  } catch {
    // getRemoteStream may not be available in all SDK versions
  }

  // Fallback: inspect PeerConnection receivers directly
  const pc = getCallPeerConnection(call);
  if (pc) {
    const receivers = pc.getReceivers();
    for (const receiver of receivers) {
      if (receiver.track?.kind === 'audio' && receiver.track.readyState === 'live') {
        const stream = new MediaStream([receiver.track]);
        void bindRemoteStreamToAudio(stream);
        return;
      }
    }
  }
}

export function WebPhoneProvider({ children }: { children: ReactNode }) {
  const handleIncomingRef = useRef<(call: Call) => void>(() => {});

  const [phoneStatus, setPhoneStatus] = useState<PhoneStatus>('idle');
  const [callStatus, setCallStatus] = useState<WebRTCCallStatus>('idle');
  const [activeCallId, setActiveCallId] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isOnHold, setIsOnHold] = useState(false);
  const [micPermission, setMicPermission] = useState<MicPermission>('unknown');
  const [voiceQuality, setVoiceQuality] = useState<VoiceConnectionQuality>('unknown');
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [audioDeviceLabel, setAudioDeviceLabel] = useState<string | null>(null);
  const [iceConnectionState, setIceConnectionState] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [incomingCall, setIncomingCall] = useState<IncomingCallUiState>(EMPTY_INCOMING_CALL);

  // Refs hold live objects that should NOT trigger re-renders
  const deviceRef = useRef<import('@telnyx/webrtc').TelnyxRTC | null>(null);
  const activeCallRef = useRef<Call | null>(null);
  const incomingCallRef = useRef<Call | null>(null);
  const callStatusRef = useRef<WebRTCCallStatus>('idle');
  const outboundDialRef = useRef(false);
  const [hasOutboundSession, setHasOutboundSession] = useState(false);
  const [hasInboundActiveSession, setHasInboundActiveSession] = useState(false);
  const [isInboundRinging, setIsInboundRinging] = useState(false);
  const phoneStatusRef = useRef<PhoneStatus>('idle');
  callStatusRef.current = callStatus;
  phoneStatusRef.current = phoneStatus;
  // Track whether we are mounted to avoid setState after unmount
  const mountedRef = useRef(true);
  const initAttemptsRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initClientRef = useRef<() => Promise<void>>(async () => {});
  const scheduleReconnectRef = useRef<(reason: string) => void>(() => {});
  const inboundRingStartedRef = useRef<number | null>(null);
  const peerCleanupRef = useRef<(() => void) | null>(null);
  const reconnectDuringCallRef = useRef(false);
  const acceptingInboundRef = useRef(false);
  const isInboundRingingLiveRef = useRef(false);
  const provisionalCallIdRef = useRef<string | null>(null);
  const promotedActiveCallsRef = useRef(new WeakSet<Call>());
  const callEventHandlersBoundRef = useRef(new WeakSet<Call>());
  const audioVerifiedCallsRef = useRef(new WeakSet<Call>());

  const twilioDevice = useTwilioDevice({
    manualInit: true,
    onIncoming: (call) => handleIncomingRef.current(call),
  });

  const { staleTabWarning } = useVoicePresence({
    phoneStatus,
    device: twilioDevice.device,
    deviceReady: twilioDevice.isReady,
    enabled: phoneStatus === 'ready' || phoneStatus === 'initializing',
  });

  const pushCallLegSync = useCallback(async (payload: {
    call_sid: string;
    provisional_id?: string | null;
    direction: 'inbound' | 'outbound';
    from_number?: string | null;
    to_number?: string | null;
    db_id?: string | null;
  }) => {
    try {
      await fetch('/api/calls/sync-leg', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      console.warn('[WebPhone] sync-leg failed', err);
    }
  }, []);

  const safeSet = useCallback(<T,>(setter: (v: T) => void, value: T) => {
    if (mountedRef.current) setter(value);
  }, []);

  const clearPendingReconnect = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (initWatchdogRef.current) {
      clearTimeout(initWatchdogRef.current);
      initWatchdogRef.current = null;
    }
  }, []);

  const scheduleReconnect = useCallback((reason: string) => {
    if (reconnectTimerRef.current) return; // one already in flight — never stack timers
    // Persistent reconnect: the voice node must NEVER give up on a transient
    // drop. A previous 3-attempt cap wedged the node in terminal 'error',
    // which sent an 'offline' heartbeat and made the inbound hunt skip the
    // browser entirely (user saw a ringing popup whose Accept could never
    // work). Now we retry with capped exponential backoff indefinitely; only
    // a genuine config failure (no credentials) is allowed to go 'error'.
    initAttemptsRef.current += 1;
    const attempt = initAttemptsRef.current;
    const delay = Math.min(1200 * Math.pow(2, Math.min(attempt - 1, 5)), 30_000);
    console.warn(`[WebPhone] reconnect scheduled (${reason}) attempt ${attempt} in ${delay}ms`);
    safeSet(setPhoneStatus, 'initializing');
    reconnectTimerRef.current = setTimeout(() => {
      reconnectTimerRef.current = null;
      if (mountedRef.current) void initClientRef.current();
    }, delay);
  }, [safeSet]);

  const bindPeerMonitor = useCallback((call: Call) => {
    peerCleanupRef.current?.();
    peerCleanupRef.current = attachPeerConnectionMonitor(call, {
      onIceState: (state, quality) => {
        safeSet(setIceConnectionState, state);
        safeSet(setVoiceQuality, quality);
        if (quality === 'disconnected' && callStatusRef.current === 'active') {
          safeSet(setIsReconnecting, true);
        } else if (quality === 'excellent' || quality === 'good') {
          safeSet(setIsReconnecting, false);
        }
      },
      onConnectionState: (state) => {
        if (state === 'failed' && callStatusRef.current === 'active') {
          safeSet(setIsReconnecting, true);
          if (!reconnectDuringCallRef.current) {
            reconnectDuringCallRef.current = true;
            scheduleReconnect('peer connection failed');
            setTimeout(() => { reconnectDuringCallRef.current = false; }, 5000);
          }
        }
      },
      onRemoteTrack: (stream) => {
        void bindRemoteStreamToAudio(stream);
      },
    });
  }, [safeSet, scheduleReconnect]);

  const promoteCallToActive = useCallback((
    call: Call,
    isIncoming: boolean,
    callId: string,
    meta?: { from?: string | null; to?: string | null },
  ) => {
    if (promotedActiveCallsRef.current.has(call)) return;
    promotedActiveCallsRef.current.add(call);

    const sid = extractCallSidFromSdkCall(call);
    if (sid) {
      const provisional = provisionalCallIdRef.current;
      void pushCallLegSync({
        call_sid: sid,
        provisional_id: provisional && provisional !== sid ? provisional : undefined,
        direction: isIncoming ? 'inbound' : 'outbound',
        from_number: meta?.from ?? undefined,
        to_number: meta?.to ?? undefined,
      });
      if (isProviderCallId(sid)) provisionalCallIdRef.current = null;
    }

    const resolvedId = sid ?? callId;
    console.log('[WebPhone] call active:', resolvedId, isIncoming ? 'inbound' : 'outbound');
    if (isIncoming) console.log('[Inbound] ACTIVE CALL', resolvedId);

    if (isIncoming) {
      outboundDialRef.current = false;
      safeSet(setHasOutboundSession, false);
      safeSet(setHasInboundActiveSession, true);
      isInboundRingingLiveRef.current = false;
      acceptingInboundRef.current = false;
      safeSet(setIsInboundRinging, false);
      inboundRingStartedRef.current = null;
      incomingCallRef.current = null;
      activeCallRef.current = call;
      safeSet(setIncomingCall, {
        phase: 'active',
        fromNumber: meta?.from ?? null,
        toNumber: meta?.to ?? null,
        callId: resolvedId,
        ringStartedAt: null,
        liveStartedAt: Date.now(),
        error: null,
      });
      window.dispatchEvent(new CustomEvent('gd-webrtc-inbound-active'));
    }

    bindRemoteMediaToTwilioCall(call);
    bindPeerMonitor(call);
    // promoteCallToActive runs once per call (guarded above).
    track('call_connected', { direction: isIncoming ? 'inbound' : 'outbound' });
    safeSet(setCallStatus, 'active');
    safeSet(setActiveCallId, resolvedId);
  }, [bindPeerMonitor, pushCallLegSync, safeSet]);

  const verifyInboundAudioAfterPromote = useCallback(async (
    call: Call,
  ): Promise<void> => {
    if (audioVerifiedCallsRef.current.has(call)) {
      return;
    }

    bindRemoteMediaToTwilioCall(call);
    bindPeerMonitor(call);

    const verified = await waitForVerifiedRemoteAudio(call);
    if (verified) {
      audioVerifiedCallsRef.current.add(call);
      return;
    }

    const snapshot = safeWebPhoneSnapshot(call);
    console.warn('[WebPhone] inbound accepted but remote audio was not verified yet', {
      status: call.status(),
      parameters: call.parameters,
      snapshot,
    });
    safeSet(setVoiceError, 'Call connected, but audio is still initializing. If you cannot hear the caller, reconnect voice and try again.');
  }, [bindPeerMonitor, safeSet]);

  const setupCallEventHandlers = useCallback((
    call: Call,
    isIncoming: boolean,
    meta?: { from?: string | null; to?: string | null },
  ) => {
    if (callEventHandlersBoundRef.current.has(call)) return;
    callEventHandlersBoundRef.current.add(call);

    let lastSyncedSid: string | null = null;
    const syncIfNeeded = () => {
      const sid = extractCallSidFromSdkCall(call);
      if (!sid || sid === lastSyncedSid) return;
      lastSyncedSid = sid;
      const provisional = provisionalCallIdRef.current;
      void pushCallLegSync({
        call_sid: sid,
        provisional_id: provisional && provisional !== sid ? provisional : undefined,
        direction: isIncoming ? 'inbound' : 'outbound',
        from_number: meta?.from ?? undefined,
        to_number: meta?.to ?? undefined,
      });
      safeSet(setActiveCallId, sid);
      if (isProviderCallId(sid)) provisionalCallIdRef.current = null;
    };

    const callId = getCallStableId(call);
    provisionalCallIdRef.current = isProviderCallId(callId) ? null : callId;

    call.on('ringing', syncIfNeeded);

    call.on('accept', () => {
      if (isIncoming && !acceptingInboundRef.current) {
        console.log('[WebPhone] ignoring pre-bridged inbound active — waiting for Accept click');
        return;
      }
      console.log('[WebPhone] call connected:', getCallStableId(call));
      syncIfNeeded();
      if (isIncoming) {
        promoteCallToActive(call, true, callId, meta);
        void verifyInboundAudioAfterPromote(call);
      } else {
        promoteCallToActive(call, false, callId, meta);
      }
    });

    call.on('disconnect', () => {
      const resolvedId = extractCallSidFromSdkCall(call) ?? callId;
      console.log('[WebPhone] call ended:', resolvedId);
      stopInboundRingtone();
      peerCleanupRef.current?.();
      peerCleanupRef.current = null;
      safeSet(setVoiceQuality, 'unknown');
      safeSet(setIceConnectionState, null);
      safeSet(setIsReconnecting, false);

      if (activeCallRef.current === call) {
        activeCallRef.current = incomingCallRef.current;
      }
      if (incomingCallRef.current === call) {
        incomingCallRef.current = null;
      }
      outboundDialRef.current = false;

      const stillLive = Boolean(
        incomingCallRef.current
        && isLiveIncomingTwilioCall(incomingCallRef.current, outboundDialRef.current),
      );

      if (!stillLive) {
        acceptingInboundRef.current = false;
        inboundRingStartedRef.current = null;
        isInboundRingingLiveRef.current = false;
        safeSet(setIsInboundRinging, false);
        safeSet(setHasOutboundSession, false);
        safeSet(setHasInboundActiveSession, false);
        safeSet(setActiveCallId, null);
        safeSet(setIsMuted, false);
        safeSet(setIsOnHold, false);
        if (isIncoming) {
          safeSet(setIncomingCall, {
            phase: 'ended',
            fromNumber: meta?.from ?? extractInboundFromNumber(call),
            toNumber: meta?.to ?? extractInboundToNumber(call),
            callId: resolvedId,
            ringStartedAt: null,
            liveStartedAt: null,
            error: null,
          });
        }
        setTimeout(() => {
          if (mountedRef.current && !activeCallRef.current && !incomingCallRef.current) {
            setCallStatus('idle');
            setIncomingCall(EMPTY_INCOMING_CALL);
          }
        }, 800);
      } else if (stillLive) {
        isInboundRingingLiveRef.current = true;
        safeSet(setIsInboundRinging, true);
        safeSet(setActiveCallId, incomingCallRef.current ? getCallStableId(incomingCallRef.current) : null);
      }
    });

    call.on('error', (error: unknown) => {
      const resolvedId = extractCallSidFromSdkCall(call) ?? callId;
      console.error('[WebPhone] call error:', error);
      stopInboundRingtone();
      acceptingInboundRef.current = false;
      peerCleanupRef.current?.();
      peerCleanupRef.current = null;
      safeSet(setVoiceQuality, 'unknown');
      safeSet(setIceConnectionState, null);
      safeSet(setIsReconnecting, false);

      if (isIncoming) {
        inboundRingStartedRef.current = null;
        isInboundRingingLiveRef.current = false;
        safeSet(setIsInboundRinging, false);
        safeSet(setHasInboundActiveSession, false);
        safeSet(setActiveCallId, null);
        safeSet(setCallStatus, 'ended');
        safeSet(setIncomingCall, {
          phase: 'failed',
          fromNumber: meta?.from ?? extractInboundFromNumber(call),
          toNumber: meta?.to ?? extractInboundToNumber(call),
          callId: resolvedId,
          ringStartedAt: null,
          liveStartedAt: null,
          error: error instanceof Error ? error.message : 'Voice call failed.',
        });
      }
    });

    call.on('cancel', () => {
      const resolvedId = extractCallSidFromSdkCall(call) ?? callId;
      console.log('[WebPhone] call cancelled:', resolvedId);
      stopInboundRingtone();
      if (isIncoming) {
        acceptingInboundRef.current = false;
        inboundRingStartedRef.current = null;
        isInboundRingingLiveRef.current = false;
        safeSet(setIsInboundRinging, false);
        safeSet(setActiveCallId, null);
        safeSet(setCallStatus, 'idle');
        safeSet(setIncomingCall, EMPTY_INCOMING_CALL);
      }
    });

    call.on('reject', () => {
      const resolvedId = extractCallSidFromSdkCall(call) ?? callId;
      console.log('[WebPhone] call rejected:', resolvedId);
      stopInboundRingtone();
      if (isIncoming) {
        acceptingInboundRef.current = false;
        inboundRingStartedRef.current = null;
        isInboundRingingLiveRef.current = false;
        safeSet(setIsInboundRinging, false);
        safeSet(setActiveCallId, null);
        safeSet(setCallStatus, 'idle');
        safeSet(setIncomingCall, EMPTY_INCOMING_CALL);
      }
    });
  }, [safeSet, promoteCallToActive, pushCallLegSync, verifyInboundAudioAfterPromote]);

  handleIncomingRef.current = (call: Call) => {
    const callId = getCallStableId(call);
    const fromNumber = extractInboundFromNumber(call);
    const toNumber = extractInboundToNumber(call);
    const status = call.status();

    console.log('[Inbound] INCOMING', call.parameters?.CallSid ?? callId, 'status=', status);
    console.log('[WebPhone] incoming call:', {
      callId,
      sid: call.parameters?.CallSid ?? null,
      refSidBefore: incomingCallRef.current?.parameters?.CallSid ?? null,
      status,
      direction: call.direction ?? null,
      from: fromNumber ?? null,
      to: toNumber ?? null,
    });

    outboundDialRef.current = false;
    safeSet(setHasOutboundSession, false);

    incomingCallRef.current = call;
    deviceRef.current = twilioDevice.device;
    safeSet(setActiveCallId, callId);

    setupCallEventHandlers(call, true, { from: fromNumber, to: toNumber });

    // Inbound SDK delivery means "ring the agent", not "the agent accepted".
    // Even if a carrier/parent leg reports open, only the Accept click may
    // transition this browser leg to connecting/active.
    safeSet(setCallStatus, status === 'closed' ? 'ended' : 'ringing');

    if (!inboundRingStartedRef.current) {
      inboundRingStartedRef.current = Date.now();
    }
    isInboundRingingLiveRef.current = true;
    safeSet(setIsInboundRinging, true);
    safeSet(setIncomingCall, {
      phase: 'incoming',
      fromNumber,
      toNumber,
      callId,
      ringStartedAt: inboundRingStartedRef.current,
      liveStartedAt: null,
      error: null,
    });
    playInboundRingtone();

    window.dispatchEvent(
      new CustomEvent('gd-webrtc-inbound-ring', {
        detail: {
          call_id: callId,
          from_number: fromNumber,
          to_number: toNumber,
          provider: 'telnyx',
        },
      }),
    );
  };

  const initClient = useCallback(async () => {
    safeSet(setPhoneStatus, 'initializing');
    deviceRef.current = twilioDevice.device;
    if (twilioDevice.voiceError) {
      safeSet(setVoiceError, twilioDevice.voiceError);
    }
    await twilioDevice.initDevice();
    deviceRef.current = twilioDevice.device;
    if (twilioDevice.isReady) {
      initAttemptsRef.current = 0;
      clearPendingReconnect();
      safeSet(setPhoneStatus, 'ready');
      safeSet(setVoiceError, null);
      safeSet(setIsReconnecting, false);
    } else if (twilioDevice.voiceError) {
      scheduleReconnect('token or device error');
    } else {
      // initDevice resolved but the socket never became ready and surfaced no
      // error — don't sit in "initializing" forever. If we're still stuck here
      // after a grace period, treat it as a failed attempt and retry.
      if (initWatchdogRef.current) clearTimeout(initWatchdogRef.current);
      initWatchdogRef.current = setTimeout(() => {
        initWatchdogRef.current = null;
        if (!mountedRef.current) return;
        if (phoneStatusRef.current === 'initializing' && !twilioDevice.isReady && !twilioDevice.voiceError) {
          console.warn('[WebPhone] voice init watchdog — still not ready after 25s, retrying');
          scheduleReconnect('init watchdog');
        }
      }, 25_000);
    }
  }, [safeSet, scheduleReconnect, clearPendingReconnect, twilioDevice]);

  useEffect(() => {
    if (phoneStatus !== 'ready') return;
    console.log('[Device] DEVICE READY');
    const beat = setInterval(() => {
      console.log('[WebPhone] device heartbeat — status:', phoneStatusRef.current);
    }, 15_000);
    return () => clearInterval(beat);
  }, [phoneStatus]);

  // Outbound ringback: play a local ring tone while an outbound call is
  // connecting or ringing; stop the moment it is answered, fails or ends.
  useEffect(() => {
    const dialing = hasOutboundSession && (callStatus === 'connecting' || callStatus === 'ringing');
    if (dialing) startRingback();
    else stopRingback();
  }, [callStatus, hasOutboundSession]);

  useEffect(() => () => stopRingback(), []);

  initClientRef.current = initClient;
  scheduleReconnectRef.current = scheduleReconnect;

  useEffect(() => {
    deviceRef.current = twilioDevice.device;
    if (twilioDevice.isReady) {
      safeSet(setPhoneStatus, 'ready');
      safeSet(setVoiceError, twilioDevice.voiceError);
    }
    if (twilioDevice.voiceError && phoneStatusRef.current === 'initializing') {
      safeSet(setVoiceError, twilioDevice.voiceError);
    }
  }, [twilioDevice.device, twilioDevice.isReady, twilioDevice.voiceError, safeSet]);

  useEffect(() => {
    const onCallEnded = () => {
      isInboundRingingLiveRef.current = false;
      safeSet(setIsInboundRinging, false);
    };
    window.addEventListener('gd-call-ended', onCallEnded);
    return () => window.removeEventListener('gd-call-ended', onCallEnded);
  }, [safeSet]);

  useEffect(() => {
    const interval = setInterval(() => {
      const st = callStatusRef.current;
      if (st !== 'connecting' && st !== 'ringing') return;
      const started = inboundRingStartedRef.current;
      if (!started || Date.now() - started < 75_000) return;
      console.warn('[WebPhone] clearing stale pre-answer leg');
      if (activeCallRef.current) {
        try { activeCallRef.current.disconnect(); } catch { /* ignore */ }
      }
      activeCallRef.current = null;
      incomingCallRef.current = null;
      outboundDialRef.current = false;
      inboundRingStartedRef.current = null;
      safeSet(setIsInboundRinging, false);
      safeSet(setHasOutboundSession, false);
      safeSet(setActiveCallId, null);
      safeSet(setCallStatus, 'idle');
      safeSet(setIncomingCall, EMPTY_INCOMING_CALL);
    }, 5000);
    return () => clearInterval(interval);
  }, [safeSet]);

  useEffect(() => {
    mountedRef.current = true;
    primeVoiceAudioOnUserGesture();
    void initClient();

    const onVoicePrepared = () => {
      console.log('[WebPhone] voice account prepared — reinitializing device');
      void initClientRef.current?.();
    };
    window.addEventListener('gd-voice-account-prepared', onVoicePrepared);

    // Honest presence: when the voice socket drops, the device is NOT reachable
    // for inbound hunt legs. Downgrade status and reconnect immediately so the
    // server never dials a dead browser (previously phoneStatus stayed 'ready'
    // forever and the hunt dialed into the void -> 21s dead air -> missed).
    // NOTE: re-init paths (voice account bootstrap, token refresh) deliberately
    // replace the client and mark the event `expected` — a fresh client is
    // already connecting there, so scheduling another reconnect would destroy
    // it mid-handshake and wedge the voice node in "connecting" forever.
    const offUnregistered = eventBus.on<{ expected?: boolean }>('DEVICE_UNREGISTERED', (payload) => {
      if (!mountedRef.current) return;
      safeSet(setPhoneStatus, 'initializing');
      if (payload?.expected) {
        console.log('[WebPhone] voice client replaced (expected) — awaiting ready');
        return;
      }
      console.warn('[WebPhone] voice socket dropped — reconnecting, presence downgraded');
      // Telemetry: record why the voice node dropped so we can diagnose
      // patterns (network blip, token expiry, tab throttling) from Sentry
      // instead of guessing after a failed inbound test.
      void import('@sentry/nextjs').then((Sentry) => {
        Sentry.addBreadcrumb({
          category: 'voice',
          message: 'voice socket dropped — reconnect scheduled',
          level: 'warning',
          data: {
            reason: 'socket closed',
            phoneStatus: phoneStatusRef.current,
            attempt: initAttemptsRef.current + 1,
            online: typeof navigator !== 'undefined' ? navigator.onLine : null,
            visible: typeof document !== 'undefined' ? document.visibilityState : null,
          },
        });
      }).catch(() => { /* telemetry best-effort */ });
      scheduleReconnectRef.current('socket closed');
    });
    const offReady = eventBus.on('DEVICE_READY', () => {
      if (!mountedRef.current) return;
      initAttemptsRef.current = 0;
      clearPendingReconnect();
      safeSet(setPhoneStatus, 'ready');
      safeSet(setVoiceError, null);
    });

    // Background tabs get their timers throttled by the browser, so a socket
    // drop while the tab is hidden may not reconnect until the user returns.
    // Reconnect immediately when the tab becomes visible again instead of
    // waiting on a throttled timer — otherwise the inbound hunt sees a dead
    // browser and skips it (ringing popup with a dead Accept button).
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (!mountedRef.current) return;
      if (phoneStatusRef.current === 'ready' && twilioDevice.isReady) return;
      console.log('[WebPhone] tab visible again — refreshing voice connection');
      clearPendingReconnect();
      void initClientRef.current?.();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      mountedRef.current = false;
      clearPendingReconnect();
      window.removeEventListener('gd-voice-account-prepared', onVoicePrepared);
      document.removeEventListener('visibilitychange', onVisibility);
      offUnregistered();
      offReady();
      twilioDevice.destroyDevice();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Mic permission + audio device resilience ───────────────────────────────
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.permissions) return;
    navigator.permissions.query({ name: 'microphone' as PermissionName }).then((result) => {
      const map = (state: string): MicPermission =>
        state === 'granted' ? 'granted' : state === 'denied' ? 'denied' : 'unknown';
      safeSet(setMicPermission, map(result.state));
      result.addEventListener('change', () => safeSet(setMicPermission, map(result.state)));
    }).catch(() => { /* permissions API not available */ });
  }, [safeSet]);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.addEventListener) return;

    const refreshDevices = async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const input = devices.find((d) => d.kind === 'audioinput' && d.deviceId);
        safeSet(setAudioDeviceLabel, input?.label || null);

        const live = callStatusRef.current;
        if ((live === 'active' || live === 'held') && activeCallRef.current) {
          try {
            activeCallRef.current.mute(false);
            bindRemoteMediaToTwilioCall(activeCallRef.current);
          } catch { /* device swap in progress */ }
        }
      } catch { /* enumerate not available */ }
    };

    navigator.mediaDevices.addEventListener('devicechange', refreshDevices);
    void refreshDevices();
    return () => navigator.mediaDevices.removeEventListener('devicechange', refreshDevices);
  }, [safeSet]);

  const requestMicPermission = useCallback(async (): Promise<boolean> => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      setMicPermission('granted');
      track('mic_tested', { result: 'granted' });
      return true;
    } catch {
      setMicPermission('denied');
      track('mic_tested', { result: 'denied' });
      return false;
    }
  }, []);

  const waitForPhoneReady = useCallback((timeoutMs = 8000): Promise<boolean> => {
    return new Promise((resolve) => {
      const deadline = Date.now() + timeoutMs;
      const check = () => {
        if (twilioDevice.isReady && twilioDevice.device) {
          deviceRef.current = twilioDevice.device;
          resolve(true);
          return;
        }
        if (phoneStatusRef.current === 'error' || Date.now() >= deadline) {
          resolve(false);
          return;
        }
        setTimeout(check, 200);
      };
      check();
    });
  }, [twilioDevice.device, twilioDevice.isReady]);

  // ── Call actions ─────────────────────────────────────────────────────────────
  const makeCall = useCallback(async (destination: string, _callerNumber?: string) => {
    // Backstop: onboarding sample leads use fictional 555-01xx numbers.
    if (isSamplePhone(destination)) {
      console.warn('[WebPhone] makeCall: refusing to dial sample number');
      return;
    }
    if (!twilioDevice.device || !twilioDevice.isReady) {
      console.warn('[WebPhone] makeCall: device not ready');
      return;
    }
    const currentStatus = callStatusRef.current;
    if (currentStatus === 'connecting' || currentStatus === 'ringing' || currentStatus === 'active' || currentStatus === 'held') {
      console.warn('[WebPhone] makeCall: call already in progress');
      return;
    }

    outboundDialRef.current = true;
    setHasOutboundSession(true);
    setCallStatus('connecting');
    setIsMuted(false);
    setIsOnHold(false);

    console.log('[WebPhone] initiating call to:', destination);
    deviceRef.current = twilioDevice.device;

    const call = await twilioDevice.makeCall(destination, _callerNumber);
    if (!call) {
      outboundDialRef.current = false;
      setHasOutboundSession(false);
      setCallStatus('idle');
      return;
    }

    if (!mountedRef.current) {
      try { call.disconnect(); } catch { /* ignore */ }
      return;
    }

    const callId = getCallStableId(call);
    activeCallRef.current = call;
    safeSet(setActiveCallId, callId);

    setupCallEventHandlers(call, false, { to: destination, from: _callerNumber ?? null });

    call.on('ringing', () => {
      console.log('[WebPhone] outbound call ringing:', getCallStableId(call));
      safeSet(setCallStatus, 'ringing');
    });
  }, [safeSet, setupCallEventHandlers, twilioDevice]);

  const answerIncomingCall = useCallback(async (): Promise<boolean> => {
    const pendingTarget = incomingCallRef.current ?? activeCallRef.current;
    console.log('[WebPhone] ACCEPT CLICKED', {
      exists: Boolean(pendingTarget),
      incomingSid: incomingCallRef.current?.parameters?.CallSid ?? null,
      activeSid: activeCallRef.current?.parameters?.CallSid ?? null,
      chosenSid: pendingTarget?.parameters?.CallSid ?? null,
      status: pendingTarget?.status?.() ?? null,
      direction: pendingTarget?.direction ?? null,
      phoneStatus: phoneStatusRef.current,
    });

    if (!pendingTarget) {
      console.warn('[WebPhone] answerIncomingCall: no incoming call');
      return false;
    }

    const pendingCallId = getCallStableId(pendingTarget);
    const pendingMeta = {
      from: extractInboundFromNumber(pendingTarget),
      to: extractInboundToNumber(pendingTarget),
    };

    await resumeVoiceAudioContext();
    await unlockRemoteAudioElement();

    acceptingInboundRef.current = true;
    stopInboundRingtone();
    safeSet(setIncomingCall, {
      phase: 'connecting',
      fromNumber: pendingMeta.from,
      toNumber: pendingMeta.to,
      callId: pendingCallId,
      ringStartedAt: inboundRingStartedRef.current,
      liveStartedAt: null,
      error: null,
    });

    // Single source of truth for accept(): prefer the orchestrator (which calls
    // call.accept() on its tracked session). If the orchestrator never received
    // this inbound call (no session → returns null), fall back to accepting the
    // live ringing Call directly so the click is never a silent no-op.
    let target: Call | null = null;
    try {
      target = await callOrchestrator.acceptIncoming({ rtcConstraints: { audio: true } });
      if (target) {
        console.log('[Inbound] accept() called', getCallStableId(target), 'via orchestrator');
      }
    } catch (err) {
      console.error('[Inbound] orchestrator accept() threw', err);
    }

    if (!target) {
      target = pendingTarget;
      try {
        const ok = await target.accept({ rtcConstraints: { audio: true } });
        if (!ok) {
          acceptingInboundRef.current = false;
          console.error('[Inbound] direct accept() reported failure', {
            status: target.status?.() ?? null,
            parameters: target.parameters,
          });
          return false;
        }
        console.log('[Inbound] accept() called', getCallStableId(target), 'direct fallback');
      } catch (err) {
        acceptingInboundRef.current = false;
        console.error('[Inbound] direct accept() threw', err, {
          status: target.status?.() ?? null,
          parameters: target.parameters,
        });
        return false;
      }
    }

    const callId = getCallStableId(target);
    const meta = {
      from: extractInboundFromNumber(target),
      to: extractInboundToNumber(target),
    };

    try {
      console.log('[WebPhone] accepting incoming call:', callId, 'status:', target.status());
      if (target.status() === 'open' && !promotedActiveCallsRef.current.has(target)) {
        promoteCallToActive(target, true, callId, meta);
        void verifyInboundAudioAfterPromote(target);
      }
      return true;
    } catch (err) {
      acceptingInboundRef.current = false;
      console.error('[WebPhone] accept failed:', err, {
        status: target.status(),
        parameters: target.parameters,
      });
      return false;
    }
  }, [promoteCallToActive, safeSet, verifyInboundAudioAfterPromote]);

  const hangup = useCallback(() => {
    const target = incomingCallRef.current ?? activeCallRef.current;
    if (target) {
      try {
        const status = target.status();
        if (status === 'pending' || status === 'ringing') {
          target.reject();
        } else {
          target.disconnect();
        }
      } catch { /* ignore */ }
    }
    stopInboundRingtone();
    activeCallRef.current = null;
    incomingCallRef.current = null;
    outboundDialRef.current = false;
    setHasOutboundSession(false);
    setHasInboundActiveSession(false);
    setIsInboundRinging(false);
    setActiveCallId(null);
    setIsMuted(false);
    setIsOnHold(false);
    setCallStatus('ended');
    setIncomingCall((prev) => prev.phase === 'idle'
      ? prev
      : { ...prev, phase: 'ended', error: null });
    setTimeout(() => { if (mountedRef.current) setCallStatus('idle'); }, 800);
  }, []);

  const toggleMute = useCallback(() => {
    if (!activeCallRef.current) return;
    try {
      const newMuted = !isMuted;
      activeCallRef.current.mute(newMuted);
      setIsMuted(newMuted);
    } catch (err) {
      console.error('[WebPhone] mute error:', err);
    }
  }, [isMuted]);

  const toggleHold = useCallback(() => {
    if (!activeCallRef.current) return;
    // Twilio SDK does not have a native hold/unhold API.
    // We use mute as a substitute to prevent audio leakage.
    try {
      const newHold = !isOnHold;
      activeCallRef.current.mute(newHold);
      setIsOnHold(newHold);
    } catch (err) {
      console.error('[WebPhone] hold error:', err);
    }
  }, [isOnHold]);

  const sendDTMF = useCallback((digit: string) => {
    try { activeCallRef.current?.sendDigits(digit); } catch { /* ignore */ }
  }, []);

  const reconnect = useCallback(() => {
    initAttemptsRef.current = 0;
    safeSet(setVoiceError, null);
    void initClient();
  }, [initClient, safeSet]);

  return (
    <WebPhoneContext.Provider
      value={{
        phoneStatus,
        callStatus,
        activeCallId,
        hasOutboundSession,
        hasInboundActiveSession,
        isInboundRinging,
        isMuted,
        isOnHold,
        micPermission,
        voiceQuality,
        isReconnecting,
        audioDeviceLabel,
        iceConnectionState,
        makeCall,
        hangup,
        answerIncomingCall,
        toggleMute,
        toggleHold,
        sendDTMF,
        reconnect,
        requestMicPermission,
        waitForPhoneReady,
        voiceError: voiceError ?? twilioDevice.voiceError,
        incomingCall,
        staleTabWarning,
      }}
    >
      {/* Hidden audio — Twilio WebRTC plays remote caller audio through this element */}
      <audio
        id={REMOTE_AUDIO_ELEMENT_ID}
        data-remote-audio={REMOTE_AUDIO_LEGACY_ID}
        autoPlay
        playsInline
        style={{ display: 'none' }}
      />
      {children}
    </WebPhoneContext.Provider>
  );
}