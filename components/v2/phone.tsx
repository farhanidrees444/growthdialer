'use client';

import {
  createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode,
} from 'react';
import type { TelnyxRTC, Call } from '@telnyx/webrtc';
import {
  INITIAL_STATE, defaultEndReason, reasonFromCause, reconnectDelayMs, reduce,
  type EngineState,
} from '@/lib/v2/engine/machine';
import { playInboundRingtone, stopInboundRingtone } from '@/lib/inbound/ringtone';

import { lineQuality, readSample, type LineQuality, type LineSample } from '@/lib/v2/line-quality';
import { playThrough, saveSoundChoice, soundChoice } from '@/lib/v2/sound-choice';

const AUDIO_ID = 'v2-remote-audio';

/** Microphone processing for every call: remove echo and background noise, level the voice. */
const MIC: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  channelCount: 1,
};

/** With the microphone picked in the sound panel. If it was unplugged, the browser uses another one. */
function micSettings(): MediaTrackConstraints {
  const id = soundChoice('mic');
  return id ? { ...MIC, deviceId: { ideal: id } } : { ...MIC };
}

/** Prefer the Opus codec: it copes best with packet loss on internet links. */
type AudioCodecs = NonNullable<ReturnType<typeof RTCRtpReceiver.getCapabilities>>['codecs'];

function opusFirst(): AudioCodecs | undefined {
  try {
    const codecs = RTCRtpReceiver.getCapabilities('audio')?.codecs ?? [];
    const opus = codecs.filter((c) => c.mimeType.toLowerCase() === 'audio/opus');
    return opus.length ? opus : undefined;
  } catch {
    return undefined;
  }
}
const TOKEN_REFRESH_MS = 50 * 60_000;
const HEARTBEAT_MS = 25_000;
const END_CARD_MS = 4000;

interface PhoneApi {
  state: EngineState;
  dial: (number: string, leadId?: string | null) => Promise<{ ok: true } | { ok: false; error: string }>;
  answer: () => void;
  decline: () => void;
  hangup: () => void;
  toggleMute: () => void;
  toggleHold: () => void;
  sendDigit: (digit: string) => void;
  reconnect: () => void;
  /** A second caller who rang while you were on a call. */
  waiting: { number: string } | null;
  /** The saved record id of the current or last call (for notes and the call result). */
  findCallRecord: () => Promise<string | null>;
  /** The number the current or last outgoing call was placed from. */
  callerId: string | null;
  /** While on, an incoming call is answered at once. Used when the server connects a picked-up call to you. */
  setAutoAnswer: (on: boolean) => void;
  /** How the current call travels. Null until it is known. */
  quality: LineQuality | null;
  /** The microphone sound of the current call. */
  micStream: () => MediaStream | null;
  /** Picks the microphone or speaker, also in the middle of a call. Empty means the computer's own. */
  chooseMic: (id: string) => Promise<void>;
  chooseSpeaker: (id: string) => void;
}

const PhoneContext = createContext<PhoneApi | null>(null);

export function usePhone(): PhoneApi {
  const ctx = useContext(PhoneContext);
  if (!ctx) throw new Error('usePhone must be used inside <PhoneProvider>');
  return ctx;
}

function header(call: Call, name: string): string | null {
  const list = (call.options as { customHeaders?: Array<{ name: string; value: string }> } | undefined)?.customHeaders ?? [];
  const hit = list.find((h) => h.name?.toLowerCase() === name.toLowerCase());
  return hit?.value?.trim() || null;
}

function phoneOrNull(value: string | null | undefined): string | null {
  const v = (value ?? '').trim();
  return /^\+?\d{7,15}$/.test(v) ? (v.startsWith('+') ? v : `+${v}`) : null;
}

/** The real caller. Transferred calls carry it in a header; a hidden caller shows our own line as "from". */
function callerNumber(call: Call): string {
  const real = header(call, 'X-GD-From-Number');
  if (real) return phoneOrNull(real) ?? 'Hidden number';
  const raw = phoneOrNull(call.options?.remoteCallerNumber);
  const ours = phoneOrNull(header(call, 'X-GD-To-Number'));
  return !raw || raw === ours ? 'Hidden number' : raw;
}

/**
 * Ask the server to start noise cancellation on a connected outgoing call.
 * The server decides (user switch). Retries briefly while the call is being registered.
 */
function startNoiseCancellation(call: Call, attempt = 0): void {
  void fetch('/api/v2/noise', {
    method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ call_id: call.telnyxIDs?.telnyxCallControlId ?? call.id }),
  }).then((res) => {
    const w = window as unknown as { __gdPhoneTrace?: unknown[] };
    void res.clone().json().catch(() => null).then((j: { started?: boolean; reason?: string; route?: number } | null) => {
      (w.__gdPhoneTrace ??= []).push({
        t: new Date().toISOString().slice(11, 23), dir: call.direction,
        state: `noise ${res.status} ${j?.started ? `started ${j.route ?? ''}` : j?.reason ?? ''}`,
      });
    });
    if (res.status === 404 && attempt < 4 && call.state === 'active') {
      window.setTimeout(() => startNoiseCancellation(call, attempt + 1), 1500);
    }
  }).catch(() => undefined);
}

/** Ask the server to record a connected call. The server decides (user switch, state rules) and records only once. */
function startRecording(call: Call, attempt = 0): void {
  void fetch('/api/v2/record', {
    method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ call_id: call.telnyxIDs?.telnyxCallControlId ?? call.id }),
  }).then((res) => {
    if (res.status === 404 && attempt < 5 && call.state === 'active') window.setTimeout(() => startRecording(call, attempt + 1), 1500);
  }).catch(() => undefined);
}

function tabId(): string {
  try {
    const existing = sessionStorage.getItem('gd_v2_tab');
    if (existing) return existing;
    const id = crypto.randomUUID();
    sessionStorage.setItem('gd_v2_tab', id);
    return id;
  } catch {
    return 'tab';
  }
}

export function PhoneProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reduce, INITIAL_STATE);
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);

  const clientRef = useRef<TelnyxRTC | null>(null);
  const callRef = useRef<Call | null>(null);
  const twinsRef = useRef<Call[]>([]);
  const acceptedRef = useRef(false);
  const noiseAskedRef = useRef<string | null>(null);
  const [waiting, setWaiting] = useState<{ number: string } | null>(null);
  const [callerId, setCallerId] = useState<string | null>(null);
  const autoAnswerRef = useRef(false);
  const answerRef = useRef<() => void>(() => undefined);
  const setAutoAnswer = useCallback((on: boolean) => { autoAnswerRef.current = on; }, []);
  const waitingRef = useRef<{ call: Call; timer: number } | null>(null);
  // What we know about the current or last call's saved record.
  const recordRef = useRef<{ dbId: string | null; ids: string[] }>({ dbId: null, ids: [] });
  const pendingEndRef = useRef<number | null>(null);
  const graceUsedRef = useRef(false);
  const localActionRef = useRef<'decline' | 'hangup' | null>(null);
  const attemptRef = useRef(0);
  const reconnectTimer = useRef<number | null>(null);
  const refreshTimer = useRef<number | null>(null);
  const aliveRef = useRef(true);
  const connectRef = useRef<() => Promise<void>>(async () => undefined);

  const attachAudio = useCallback((call: Call) => {
    const el = document.getElementById(AUDIO_ID) as HTMLAudioElement | null;
    const stream = call.remoteStream;
    if (!el || !stream) return;
    if (el.srcObject !== stream) el.srcObject = stream;
    const speaker = soundChoice('speaker');
    if (speaker) void playThrough(el, speaker);
    void el.play().catch(() => undefined);
  }, []);

  const scheduleReconnect = useCallback(() => {
    if (!aliveRef.current || reconnectTimer.current !== null) return;
    const delay = reconnectDelayMs(attemptRef.current);
    attemptRef.current += 1;
    reconnectTimer.current = window.setTimeout(() => {
      reconnectTimer.current = null;
      void connectRef.current();
    }, delay);
  }, []);

  const onCallUpdate = useCallback((call: Call) => {
    const current = stateRef.current.call;
    const live = current && current.phase !== 'ended';
    const now = Date.now();

    // Short trace of what the voice service reports, for diagnosing call issues.
    try {
      const w = window as unknown as { __gdPhoneTrace?: unknown[] };
      (w.__gdPhoneTrace ??= []).push({
        t: new Date(now).toISOString().slice(11, 23), id: call.id.slice(0, 8), dir: call.direction,
        state: call.state, prev: call.prevState, cause: call.cause ?? null,
        ctrl: call.telnyxIDs?.telnyxCallControlId?.slice(0, 12) ?? null,
      });
      if (w.__gdPhoneTrace.length > 200) w.__gdPhoneTrace.shift();
    } catch { /* ignore */ }

    // The second caller stopped ringing (hung up, or was sent on by the server).
    if (waitingRef.current?.call === call && (call.state === 'hangup' || call.state === 'destroy' || call.state === 'purge')) {
      window.clearTimeout(waitingRef.current.timer);
      waitingRef.current = null;
      setWaiting(null);
      return;
    }

    // The voice service can announce the same incoming call more than once.
    // Same id = same call: keep the newest handle and carry on.
    if (callRef.current && callRef.current !== call && callRef.current.id === call.id) {
      if (!twinsRef.current.includes(callRef.current)) twinsRef.current.push(callRef.current);
      if (!twinsRef.current.includes(call)) twinsRef.current.push(call);
      const dead = (c: Call) => c.state === 'hangup' || c.state === 'destroy' || c.state === 'purge';
      if (dead(call)) {
        // One handle of the pair closed: the call lives on while the other is open.
        const alive = twinsRef.current.find((c) => !dead(c));
        if (alive) { callRef.current = alive; return; }
      } else if (dead(callRef.current)) {
        callRef.current = call;
      } else if (call.state === 'active' && acceptedRef.current) {
        // The voice service re-attached a call we are on (seen a few seconds after a call the app
        // answered by itself). The new handle carries the sound from here on; the old one is gone
        // without ever reporting that it closed.
        twinsRef.current = [call];
        callRef.current = call;
      } else {
        return; // both open: keep the handle we already have
      }
    }

    // The first handle of an incoming call is often cancelled a moment before
    // its replacement arrives. A ring that follows within the grace window is
    // the same call: adopt the new handle and keep ringing.
    if (call.direction === 'inbound' && call.state === 'ringing' && pendingEndRef.current !== null) {
      window.clearTimeout(pendingEndRef.current);
      pendingEndRef.current = null;
      callRef.current = call;
      twinsRef.current = [call];
      if (autoAnswerRef.current) { window.setTimeout(() => answerRef.current(), 60); window.setTimeout(() => answerRef.current(), 700); }
      return;
    }

    // A brand-new incoming call.
    if (call.direction === 'inbound' && call.state === 'ringing' && callRef.current !== call) {
      if (live) {
        // While our incoming call is still ringing, a second announcement is
        // the same call under another handle: keep it as a twin. During a live
        // call a second caller is left alone and reaches voicemail by timeout.
        if (current?.direction === 'incoming' && current.phase === 'ringing' && !twinsRef.current.includes(call)) {
          twinsRef.current.push(call);
          // When the app answers by itself, the first handle is often withdrawn within a second.
          // Answer the handle that replaces it, or the call is never picked up.
          if (autoAnswerRef.current) { window.setTimeout(() => answerRef.current(), 60); window.setTimeout(() => answerRef.current(), 700); }
          return;
        }
        const sid = call.telnyxIDs?.telnyxCallControlId;
        // The voice service can replace the handle of a call we already picked up (seen when the app
        // answers by itself within a second). Take the new handle over, or the call goes silent and drops.
        if (sid && recordRef.current.ids.includes(sid) && acceptedRef.current && current?.direction === 'incoming' && !localActionRef.current) {
          if (!twinsRef.current.includes(call)) twinsRef.current.push(call);
          callRef.current = call;
          void call.answer().catch(() => undefined);
          return;
        }
        // A different caller while we are talking: show a notice, nothing else.
        const sameCall = twinsRef.current.includes(call) || (sid ? recordRef.current.ids.includes(sid) : false);
        if (!sameCall && !waitingRef.current && (current?.phase === 'active' || current?.phase === 'held')) {
          const timer = window.setTimeout(() => { waitingRef.current = null; setWaiting(null); }, 45_000);
          waitingRef.current = { call, timer };
          setWaiting({ number: callerNumber(call) });
        }
        return;
      }
      callRef.current = call;
      twinsRef.current = [call];
      acceptedRef.current = false;
      graceUsedRef.current = false;
      localActionRef.current = null;
      recordRef.current = { dbId: null, ids: call.telnyxIDs?.telnyxCallControlId ? [call.telnyxIDs.telnyxCallControlId] : [] };
      dispatch({ type: 'INCOMING', id: call.id, number: callerNumber(call), name: /[a-z]/i.test(call.options?.remoteCallerName ?? '') ? call.options?.remoteCallerName ?? null : null, at: now });
      // Answer once the ringing state has been recorded; try twice in case the first is too early.
      if (autoAnswerRef.current) { for (const ms of [120, 600, 1400]) window.setTimeout(() => answerRef.current(), ms); return; }
      playInboundRingtone();
      return;
    }

    if (callRef.current !== call) {
      if (!twinsRef.current.includes(call)) return;
      if (call.state === 'active') callRef.current = call; // the handle that connected
      else return;
    }
    const id = stateRef.current.call?.id ?? call.id;
    const serviceId = call.telnyxIDs?.telnyxCallControlId;
    if (serviceId && !recordRef.current.ids.includes(serviceId)) recordRef.current.ids.push(serviceId);

    switch (call.state) {
      case 'active':
        // An incoming call only counts as answered after the user accepts it.
        if (call.direction === 'inbound' && !acceptedRef.current) break;
        stopInboundRingtone();
        if (noiseAskedRef.current !== call.id) {
          noiseAskedRef.current = call.id;
          startNoiseCancellation(call);
          startRecording(call);
        }
        attachAudio(call);
        dispatch({ type: 'RESUMED', id });
        dispatch({ type: 'ANSWERED', id, at: now });
        break;
      case 'early':
        attachAudio(call); // ringback from the network
        break;
      case 'held':
        dispatch({ type: 'HELD', id });
        break;
      case 'hangup':
      case 'destroy':
      case 'purge': {
        const twin = twinsRef.current.find((c) => c !== call && c.state !== 'hangup' && c.state !== 'destroy' && c.state !== 'purge');
        if (twin && !localActionRef.current) { callRef.current = twin; break; }
        twinsRef.current = [];
        const ringingIncoming = stateRef.current.call?.direction === 'incoming'
          && stateRef.current.call.phase === 'ringing' && !acceptedRef.current && !localActionRef.current;
        if (ringingIncoming && pendingEndRef.current === null && !graceUsedRef.current) {
          // Wait briefly for a replacement handle before calling it missed.
          graceUsedRef.current = true;
          callRef.current = null;
          pendingEndRef.current = window.setTimeout(() => {
            pendingEndRef.current = null;
            const waiting = stateRef.current.call;
            if (!waiting || waiting.phase !== 'ringing') return;
            stopInboundRingtone();
            dispatch({ type: 'ENDED', id: waiting.id, at: Date.now(), reason: 'missed' });
            window.setTimeout(() => dispatch({ type: 'CLEAR' }), END_CARD_MS);
          }, 1500);
          break;
        }
        stopInboundRingtone();
        const snapshot = stateRef.current.call;
        const reason = snapshot
          ? (localActionRef.current ? defaultEndReason(snapshot, localActionRef.current) : reasonFromCause(call.cause, snapshot) ?? defaultEndReason(snapshot, null))
          : undefined;
        dispatch({ type: 'ENDED', id, at: now, reason });
        callRef.current = null;
        localActionRef.current = null;
        window.setTimeout(() => dispatch({ type: 'CLEAR' }), END_CARD_MS);
        break;
      }
      default:
        break;
    }
  }, [attachAudio]);

  const connect = useCallback(async () => {
    if (!aliveRef.current) return;
    dispatch({ type: 'LINE_CONNECTING' });
    try {
      const res = await fetch('/api/voice/token', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' } });
      const data = (await res.json().catch(() => ({}))) as { login_token?: string; token?: string };
      const token = data.login_token ?? data.token;
      if (!res.ok || !token) throw new Error(`token ${res.status}`);

      const { TelnyxRTC: Rtc } = await import('@telnyx/webrtc');
      if (!aliveRef.current) return;

      // Replace any previous client; its late events are ignored below.
      const previous = clientRef.current;
      const client = new Rtc({ login_token: token });
      client.remoteElement = AUDIO_ID;
      // Applies to answered (incoming) calls too; no microphone prompt happens here.
      void client.setAudioSettings(micSettings()).catch(() => undefined);
      clientRef.current = client;
      if (previous && !callRef.current) { try { previous.disconnect(); } catch { /* ignore */ } }

      client.on('telnyx.ready', () => {
        if (clientRef.current !== client) return;
        attemptRef.current = 0;
        dispatch({ type: 'LINE_READY' });
      });
      const lost = (error?: unknown) => {
        if (clientRef.current !== client) return;
        dispatch({ type: 'LINE_LOST', error: error instanceof Error ? error.message : undefined });
        scheduleReconnect();
      };
      client.on('telnyx.error', lost);
      client.on('telnyx.socket.close', () => lost());
      client.on('telnyx.notification', (n: { type?: string; call?: Call }) => {
        if (clientRef.current !== client || n.type !== 'callUpdate' || !n.call) return;
        onCallUpdate(n.call);
      });
      client.connect();

      if (refreshTimer.current !== null) window.clearTimeout(refreshTimer.current);
      refreshTimer.current = window.setTimeout(() => {
        // Refresh the sign-in before it expires, but never in the middle of a call.
        const retry = () => (callRef.current ? window.setTimeout(retry, 30_000) : void connectRef.current());
        retry();
      }, TOKEN_REFRESH_MS);
    } catch (err) {
      dispatch({ type: 'LINE_LOST', error: err instanceof Error ? err.message : 'connect failed' });
      scheduleReconnect();
    }
  }, [onCallUpdate, scheduleReconnect]);

  useEffect(() => { connectRef.current = connect; }, [connect]);

  // Connect on mount; reconnect when the network or the tab comes back.
  useEffect(() => {
    aliveRef.current = true;
    queueMicrotask(() => void connectRef.current());
    const wake = () => {
      if (stateRef.current.line !== 'ready' && reconnectTimer.current === null) {
        attemptRef.current = 0;
        void connectRef.current();
      }
    };
    const onVisible = () => { if (document.visibilityState === 'visible') wake(); };
    window.addEventListener('online', wake);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      aliveRef.current = false;
      window.removeEventListener('online', wake);
      document.removeEventListener('visibilitychange', onVisible);
      if (reconnectTimer.current !== null) window.clearTimeout(reconnectTimer.current);
      if (refreshTimer.current !== null) window.clearTimeout(refreshTimer.current);
      stopInboundRingtone();
      try { clientRef.current?.disconnect(); } catch { /* ignore */ }
      clientRef.current = null;
    };
  }, []);

  // Presence: tell the server this browser can take calls (or cannot).
  const line = state.line;
  useEffect(() => {
    const send = (presence: 'online' | 'away' | 'offline', beacon = false) => {
      const body = JSON.stringify({
        presence_status: presence,
        phone_status: line === 'ready' ? 'ready' : 'initializing',
        device_state: line === 'ready' ? 'registered' : 'registering',
        tab_id: tabId(),
        workspace_id: null,
      });
      if (beacon && navigator.sendBeacon) {
        navigator.sendBeacon('/api/agent-presence/heartbeat', new Blob([body], { type: 'application/json' }));
        return;
      }
      void fetch('/api/agent-presence/heartbeat', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body }).catch(() => undefined);
    };
    const current = () => (line === 'ready' ? 'online' : 'away');
    send(current());
    const timer = window.setInterval(() => send(navigator.onLine ? current() : 'offline'), HEARTBEAT_MS);
    const bye = () => send('offline', true);
    window.addEventListener('pagehide', bye);
    return () => { window.clearInterval(timer); window.removeEventListener('pagehide', bye); };
  }, [line]);

  const dial = useCallback<PhoneApi['dial']>(async (number, leadId) => {
    const client = clientRef.current;
    if (!client || stateRef.current.line !== 'ready') return { ok: false, error: 'Your line is still connecting. Try again in a moment.' };
    if (stateRef.current.call && stateRef.current.call.phase !== 'ended') return { ok: false, error: 'You are already on a call.' };

    let to = number;
    let from: string | null = null;
    try {
      const res = await fetch('/api/calls/dial', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: number, lead_id: leadId ?? undefined, preflight: true }),
      });
      const data = (await res.json().catch(() => ({}))) as { allowed?: boolean; to?: string; from_number?: string | null; error?: string };
      if (!res.ok || !data.allowed) return { ok: false, error: data.error ?? 'This call is not allowed right now.' };
      to = data.to ?? number;
      from = data.from_number ?? null;
    } catch {
      return { ok: false, error: 'We could not reach the server. Check your connection.' };
    }
    if (!from) return { ok: false, error: 'No active phone number to call from. Add one in Settings.' };
    setCallerId(from);

    try {
      const call = client.newCall({ destinationNumber: to, callerNumber: from, audio: micSettings(), video: false, preferred_codecs: opusFirst() as never });
      callRef.current = call;
      localActionRef.current = null;
      const record = { dbId: null as string | null, ids: [call.id] };
      recordRef.current = record;
      dispatch({ type: 'DIAL', id: call.id, number: to, at: Date.now() });

      // Register the call so it is logged against the lead. The voice service
      // assigns its own id a moment after dialing; prefer that one.
      const register = (attempt: number) => {
        if (callRef.current !== call) return;
        const controlId = call.telnyxIDs?.telnyxCallControlId;
        if (!controlId && attempt < 6) { window.setTimeout(() => register(attempt + 1), 500); return; }
        void fetch('/api/calls/dial', {
          method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ to, lead_id: leadId ?? undefined, call_control_id: controlId ?? call.id }),
        }).then((res) => res.json()).then((data: { db_id?: string | null }) => {
          if (data?.db_id) record.dbId = data.db_id;
        }).catch(() => undefined);
      };
      window.setTimeout(() => register(0), 600);
      return { ok: true };
    } catch {
      return { ok: false, error: 'The call could not be started. Check that your microphone is allowed.' };
    }
  }, []);

  const findCallRecord = useCallback(async (): Promise<string | null> => {
    const record = recordRef.current;
    if (record.dbId) return record.dbId;
    // Twin handles of an incoming call carry the id the server knows.
    for (const c of [callRef.current, ...twinsRef.current]) {
      const sid = c?.telnyxIDs?.telnyxCallControlId;
      if (sid && !record.ids.includes(sid)) record.ids.push(sid);
    }
    if (record.ids.length === 0) return null;
    try {
      const res = await fetch('/api/v2/calls/find', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: record.ids }),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string | null };
      if (data.id && recordRef.current === record) record.dbId = data.id;
      return data.id ?? null;
    } catch {
      return null;
    }
  }, []);

  const answer = useCallback(() => {
    if (!callRef.current || stateRef.current.call?.phase !== 'ringing') return;
    // Answer the newest open handle of this call.
    const open = twinsRef.current.filter((c) => c.state !== 'hangup' && c.state !== 'destroy' && c.state !== 'purge');
    const call = open[open.length - 1] ?? callRef.current;
    callRef.current = call;
    acceptedRef.current = true;
    stopInboundRingtone();
    if (call.state === 'active') {
      // Already joined by the voice service: just open the audio.
      attachAudio(call);
      if (noiseAskedRef.current !== call.id) { noiseAskedRef.current = call.id; startNoiseCancellation(call); startRecording(call); }
      dispatch({ type: 'ANSWERED', id: stateRef.current.call?.id ?? call.id, at: Date.now() });
      return;
    }
    if (call.state === 'answering') return; // already being picked up
    void call.answer().catch(() => {
      localActionRef.current = null;
      void call.hangup().catch(() => undefined);
    });
  }, [attachAudio]);
  useEffect(() => { answerRef.current = answer; }, [answer]);

  const end = useCallback((action: 'decline' | 'hangup') => {
    const call = callRef.current;
    if (!call) {
      // Declined in the short gap between two handles: stop the ring now.
      if (pendingEndRef.current !== null && stateRef.current.call) {
        window.clearTimeout(pendingEndRef.current);
        pendingEndRef.current = null;
        stopInboundRingtone();
        dispatch({ type: 'ENDED', id: stateRef.current.call.id, at: Date.now(), reason: action === 'decline' ? 'declined' : 'cancelled' });
        window.setTimeout(() => dispatch({ type: 'CLEAR' }), END_CARD_MS);
      }
      return;
    }
    localActionRef.current = action;
    stopInboundRingtone();
    for (const twin of twinsRef.current) {
      if (twin !== call) void twin.hangup().catch(() => undefined);
    }
    void call.hangup().catch(() => undefined);
  }, []);

  const toggleMute = useCallback(() => {
    const call = callRef.current;
    const current = stateRef.current.call;
    if (!call || !current || current.phase === 'ended') return;
    if (current.muted) call.unmuteAudio(); else call.muteAudio();
    dispatch({ type: 'MUTED', id: current.id, muted: !current.muted });
  }, []);

  const toggleHold = useCallback(() => {
    const call = callRef.current;
    const current = stateRef.current.call;
    if (!call || !current) return;
    if (current.phase === 'active') void call.hold().then(() => dispatch({ type: 'HELD', id: current.id })).catch(() => undefined);
    else if (current.phase === 'held') void call.unhold().then(() => dispatch({ type: 'RESUMED', id: current.id })).catch(() => undefined);
  }, []);

  const sendDigit = useCallback((digit: string) => {
    if (/^[0-9*#]$/.test(digit)) callRef.current?.dtmf(digit);
  }, []);

  const micStream = useCallback(() => callRef.current?.localStream ?? null, []);
  const chooseMic = useCallback(async (id: string) => {
    saveSoundChoice('mic', id);
    void clientRef.current?.setAudioSettings(micSettings()).catch(() => undefined);
    const call = callRef.current;
    const phase = stateRef.current.call?.phase;
    if (call && (phase === 'active' || phase === 'held' || phase === 'dialing')) {
      // Only a microphone that is really there: asking for a missing one would count as a line fault.
      const mics = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter((d) => d.kind === 'audioinput' && d.deviceId);
      const target = mics.find((d) => d.deviceId === (id || 'default')) ?? (id ? undefined : mics[0]);
      if (target && callRef.current === call) await call.setAudioInDevice(target.deviceId, stateRef.current.call?.muted ?? false).catch(() => undefined);
    }
  }, []);
  const chooseSpeaker = useCallback((id: string) => {
    saveSoundChoice('speaker', id);
    void playThrough(document.getElementById(AUDIO_ID) as HTMLAudioElement | null, id);
  }, []);

  // Listen to how the call travels, every three seconds while someone is on the line.
  const [quality, setQuality] = useState<LineQuality | null>(null);
  const talkingId = state.call?.phase === 'active' ? state.call.id : null;
  useEffect(() => {
    if (!talkingId) return undefined;
    let before: LineSample | null = null;
    let alive = true;
    const check = async () => {
      try {
        const report = await callRef.current?.peer?.instance?.getStats();
        if (!report || !alive) return;
        const now = readSample(report as unknown as Iterable<[string, Record<string, unknown>]>);
        const next = lineQuality(before, now);
        before = now;
        if (next) setQuality(next);
      } catch { /* the call is ending */ }
    };
    void check();
    const timer = window.setInterval(() => void check(), 3000);
    return () => { alive = false; window.clearInterval(timer); setQuality(null); };
  }, [talkingId]);

  const reconnect = useCallback(() => {
    attemptRef.current = 0;
    void connectRef.current();
  }, []);

  const api = useMemo<PhoneApi>(() => ({
    state, dial, answer, decline: () => end('decline'), hangup: () => end('hangup'), toggleMute, toggleHold, sendDigit, reconnect, findCallRecord, waiting, setAutoAnswer, callerId, quality, micStream, chooseMic, chooseSpeaker,
  }), [state, dial, answer, end, toggleMute, toggleHold, sendDigit, reconnect, findCallRecord, waiting, setAutoAnswer, callerId, quality, micStream, chooseMic, chooseSpeaker]);

  return (
    <PhoneContext.Provider value={api}>
      {children}
      <audio id={AUDIO_ID} autoPlay playsInline className="hidden" />
    </PhoneContext.Provider>
  );
}
