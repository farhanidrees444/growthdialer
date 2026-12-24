'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, Square, Trash2 } from 'lucide-react';
import { PlanLock, SetRow } from '@/components/v2/set';
import { Player } from '@/components/v2/player';

interface Saved { seconds: number; used: number; playUrl: string | null }
const MAX_SECONDS = 40;

/** Turn any browser recording into a small WAV file (16 kHz, one channel) that phone systems can play. */
async function toWav(blob: Blob): Promise<{ wav: Blob; seconds: number }> {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  void ctx.close();
  const rate = 16000;
  const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * rate), rate);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start();
  const data = (await offline.startRendering()).getChannelData(0);
  const buf = new ArrayBuffer(44 + data.length * 2);
  const view = new DataView(buf);
  const text = (o: number, t: string) => { for (let i = 0; i < t.length; i += 1) view.setUint8(o + i, t.charCodeAt(i)); };
  text(0, 'RIFF'); view.setUint32(4, 36 + data.length * 2, true); text(8, 'WAVE'); text(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i += 1) {
    const v = Math.max(-1, Math.min(1, data[i]));
    view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  return { wav: new Blob([buf], { type: 'audio/wav' }), seconds: decoded.duration };
}

/** Settings section: record the message that is left when a call reaches an answering machine. */
export function VoicemailMessage({ locked = false }: { locked?: boolean }) {
  const [available, setAvailable] = useState(true);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [state, setState] = useState<'idle' | 'recording' | 'review' | 'saving'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [draft, setDraft] = useState<{ wav: Blob; seconds: number; url: string } | null>(null);
  const [error, setError] = useState('');
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/v2/voicemail-message', { credentials: 'same-origin' });
      const json = (await res.json()) as { available?: boolean; message?: Saved | null };
      if (!res.ok) throw new Error('load');
      setAvailable(json.available !== false);
      setSaved(json.message ?? null);
    } catch { /* keep what is shown */ } finally { setLoaded(true); }
  }, []);
  useEffect(() => { queueMicrotask(() => void load()); }, [load]);

  useEffect(() => {
    if (state !== 'recording') return undefined;
    const started = Date.now();
    const timer = window.setInterval(() => {
      const s = Math.floor((Date.now() - started) / 1000);
      setElapsed(s);
      if (s >= MAX_SECONDS) recorder.current?.stop();
    }, 250);
    return () => window.clearInterval(timer);
  }, [state]);

  const start = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const rec = new MediaRecorder(stream);
      chunks.current = [];
      rec.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        void toWav(new Blob(chunks.current, { type: rec.mimeType }))
          .then(({ wav, seconds }) => { setDraft({ wav, seconds, url: URL.createObjectURL(wav) }); setState('review'); })
          .catch(() => { setError('That recording could not be read. Record it again.'); setState('idle'); });
      };
      recorder.current = rec;
      rec.start();
      setElapsed(0);
      setState('recording');
    } catch {
      setError('Allow the microphone for this site, then try again.');
    }
  };
  const save = async () => {
    if (!draft) return;
    setState('saving'); setError('');
    try {
      const res = await fetch(`/api/v2/voicemail-message?seconds=${Math.round(draft.seconds)}`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'audio/wav' }, body: draft.wav });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) { setError(json.error ?? 'The recording could not be saved. Try again.'); setState('review'); return; }
      URL.revokeObjectURL(draft.url);
      setDraft(null); setState('idle');
      void load();
    } catch {
      setError('No connection. Check your internet and try again.'); setState('review');
    }
  };
  const remove = async () => {
    await fetch('/api/v2/voicemail-message', { method: 'DELETE', credentials: 'same-origin' }).catch(() => undefined);
    void load();
  };

  if (!available) return null;
  if (locked) return <SetRow id="vm-message" title="Voicemail message" text="Leave your recorded message on a voicemail with one key."><PlanLock /></SetRow>;
  return (
    <div className="set-row">
      <div className="set-text">
        <div className="t">Voicemail message</div>
        <div className="mute">{saved && state === 'idle' ? `Press V in a call to leave it on their voicemail. The parallel dialer can leave it by itself, once you turn that on under how you call. ${saved.seconds} seconds long, left ${saved.used} ${saved.used === 1 ? 'time' : 'times'}.` : `Leave it on a voicemail with one key. Say your name, your company and a number to call back, in up to ${MAX_SECONDS} seconds.`}</div>
        <div className="mute">In the United States, a recorded message to a mobile phone generally needs that person’s consent first.</div>
        {error && <div role="alert" className="text-[var(--bad)]">{error}</div>}
      </div>
      {state === 'recording' ? (
        <div className="flex items-center gap-3"><span role="status" className="num font-semibold">{elapsed} of {MAX_SECONDS} seconds</span><button type="button" className="btn btn-40 btn-end" onClick={() => recorder.current?.stop()}><Square size={14} aria-hidden="true" />Stop</button></div>
      ) : state === 'review' || state === 'saving' ? (
        <div className="flex gap-2"><button type="button" className="btn btn-40 btn-primary" disabled={state === 'saving'} onClick={() => void save()}>{state === 'saving' ? 'Saving…' : 'Use this message'}</button><button type="button" className="btn btn-40" disabled={state === 'saving'} onClick={() => { if (draft) URL.revokeObjectURL(draft.url); setDraft(null); setState('idle'); }}>Discard</button></div>
      ) : (
        <div className="flex gap-2">{saved && <button type="button" className="btn btn-40 btn-ghost btn-danger-text" onClick={() => void remove()}><Trash2 size={15} aria-hidden="true" />Remove</button>}<button type="button" className="btn btn-40" disabled={!loaded} onClick={() => void start()}><Mic size={15} aria-hidden="true" />{saved ? 'Record again' : 'Record a message'}</button></div>
      )}
      {draft && state !== 'recording' ? <div className="basis-full"><Player key={draft.url} src={draft.url} seconds={draft.seconds} label="your new message" /></div>
        : state === 'idle' && saved?.playUrl ? <div className="basis-full"><Player key={saved.playUrl} src={saved.playUrl} seconds={saved.seconds} label="your voicemail message" /></div> : null}
    </div>
  );
}
