'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Headphones, Mic, Volume2 } from 'lucide-react';
import { Select } from '@/components/v2/controls';
import { usePhone } from '@/components/v2/phone';
import { playThrough, soundChoice } from '@/lib/v2/sound-choice';
import type { LineQuality } from '@/lib/v2/line-quality';

const LINE: Record<LineQuality, { bars: number; color: string; title: string; text: string }> = {
  good: { bars: 4, color: 'var(--ok)', title: 'Good line', text: 'You hear each other with no gaps.' },
  fair: { bars: 2, color: 'var(--wait)', title: 'Unsteady line', text: 'Some words may drop. Move closer to your Wi-Fi.' },
  weak: { bars: 1, color: 'var(--bad)', title: 'Weak line', text: 'Move closer to your Wi-Fi, or close video and downloads.' },
};

/** Four small bars for the line, like the signal on a phone. */
export function LineBars({ quality, dark }: { quality: LineQuality | null; /** On the violet call bar. */ dark?: boolean }) {
  const q = quality ? LINE[quality] : null;
  const color = dark ? (quality === 'good' ? '#fff' : '#fcd34d') : q?.color;
  return <span className="lbars" role="img" aria-label={q?.title ?? 'Checking your line'}>{[0, 1, 2, 3].map((i) => <i key={i} style={{ height: 5 + i * 3, background: q && i < q.bars ? color : undefined }} />)}</span>;
}

/** Moves with your voice, so you can see that the microphone works. */
function VoiceLevel({ stream }: { stream: MediaStream | null }) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!stream || stream.getAudioTracks().length === 0) return undefined;
    const ctx = new AudioContext();
    const source = ctx.createMediaStreamSource(stream);
    const meter = ctx.createAnalyser();
    meter.fftSize = 512;
    source.connect(meter);
    const data = new Uint8Array(meter.fftSize);
    const bars = box.current?.children;
    const timer = window.setInterval(() => {
      meter.getByteTimeDomainData(data);
      let sum = 0;
      for (const v of data) sum += ((v - 128) / 128) ** 2;
      const level = Math.min(1, Math.sqrt(sum / data.length) * 6);
      if (bars) for (let i = 0; i < bars.length; i += 1) (bars[i] as HTMLElement).dataset.on = String(level * bars.length > i + 0.3);
    }, 80);
    return () => { window.clearInterval(timer); source.disconnect(); void ctx.close(); };
  }, [stream]);
  return <span ref={box} className="vlevel" aria-hidden="true">{Array.from({ length: 20 }, (_, i) => <i key={i} />)}</span>;
}

/** Microphone, speaker and, on a call, how good the line is. */
export function SoundPanel() {
  const { state, quality, micStream, chooseMic, chooseSpeaker } = usePhone();
  const phase = state.call?.phase;
  const onCall = phase === 'active' || phase === 'held';
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [mic, setMic] = useState(() => soundChoice('mic'));
  const [speaker, setSpeaker] = useState(() => soundChoice('speaker'));
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const list = useCallback(() => { void navigator.mediaDevices?.enumerateDevices().then(setDevices).catch(() => undefined); }, []);
  useEffect(() => {
    list();
    navigator.mediaDevices?.addEventListener('devicechange', list);
    return () => navigator.mediaDevices?.removeEventListener('devicechange', list);
  }, [list]);

  // On a call, listen to the microphone the call already uses. Otherwise open it only while this panel is open.
  useEffect(() => {
    let alive = true;
    let own: MediaStream | null = null;
    if (onCall) {
      queueMicrotask(() => { if (alive) setStream(micStream()); });
      return () => { alive = false; };
    }
    void navigator.mediaDevices?.getUserMedia({ audio: mic ? { deviceId: { ideal: mic } } : true })
      .then((s) => { own = s; if (!alive) { s.getTracks().forEach((t) => t.stop()); return; } setStream(s); setProblem(null); list(); })
      .catch((e: Error) => { if (alive) setProblem(e.name === 'NotFoundError' ? 'No microphone was found. Plug one in and try again.' : 'Allow the microphone for this site: click the icon beside the address, then Allow.'); });
    return () => { alive = false; own?.getTracks().forEach((t) => t.stop()); };
  }, [onCall, mic, version, micStream, list]);

  const options = (kind: MediaDeviceKind, picked: string) => {
    const found = devices.filter((d) => d.kind === kind && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications');
    const rows = [{ value: '', label: 'Same as my computer' }, ...found.map((d, i) => ({ value: d.deviceId, label: d.label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '') || `${kind === 'audioinput' ? 'Microphone' : 'Speaker'} ${i + 1}` }))];
    return { rows, value: rows.some((r) => r.value === picked) ? picked : '' };
  };
  const mics = options('audioinput', mic), speakers = options('audiooutput', speaker);
  const canPickSpeaker = typeof HTMLMediaElement !== 'undefined' && 'setSinkId' in HTMLMediaElement.prototype;
  const line = quality ? LINE[quality] : null;

  const testSpeaker = () => {
    const ctx = new AudioContext();
    const out = ctx.createMediaStreamDestination();
    [523, 659, 784].forEach((f, i) => {
      const osc = ctx.createOscillator(), gain = ctx.createGain(), at = ctx.currentTime + 0.1 + i * 0.18;
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(0.18, at + 0.02); gain.gain.exponentialRampToValueAtTime(0.001, at + 0.35);
      osc.connect(gain); gain.connect(out); osc.start(at); osc.stop(at + 0.4);
    });
    const el = new Audio();
    el.srcObject = out.stream;
    void playThrough(el, speakers.value).then(() => el.play()).catch(() => undefined);
    window.setTimeout(() => { el.srcObject = null; void ctx.close(); }, 1500);
  };

  return (
    <div className="flex flex-col gap-[18px] p-5">
      {onCall && (
        <div className="flex items-center gap-3" role="status"><LineBars quality={quality} /><div style={{ lineHeight: 1.4 }}><b className="font-semibold">{line?.title ?? 'Checking your line'}</b><small className="mute block text-xs">{phase === 'held' ? 'The call is on hold.' : line?.text ?? 'This takes a few seconds.'}</small></div></div>
      )}
      <div className="formrow">Microphone
        <Select label="Microphone" value={mics.value} options={mics.rows} className="btn-40 w-full" icon={<Mic size={16} aria-hidden="true" />} onChange={(v) => { setMic(v); void chooseMic(v).then(() => setVersion((n) => n + 1)); }} />
      </div>
      {problem ? <div role="alert" className="-mt-2 text-[var(--bad)]">{problem}</div>
        : <div className="-mt-2 flex items-center gap-3"><small className="mute whitespace-nowrap text-xs">{state.call?.muted && onCall ? 'You are muted' : 'Your voice'}</small><VoiceLevel stream={stream} /></div>}
      <div className="formrow">Speaker
        {canPickSpeaker ? <Select label="Speaker" value={speakers.value} options={speakers.rows} className="btn-40 w-full" icon={<Headphones size={16} aria-hidden="true" />} onChange={(v) => { setSpeaker(v); chooseSpeaker(v); }} />
          : <span>This browser plays calls on your computer&apos;s own speaker.</span>}
      </div>
      {!onCall && <button type="button" className="btn btn-40" onClick={testSpeaker}><Volume2 size={16} aria-hidden="true" />Play a test sound</button>}
    </div>
  );
}
