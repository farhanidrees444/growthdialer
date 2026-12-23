'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { formatDuration } from '@/lib/v2/call-view';

const BARS = 72;

interface Sound { peaks: number[]; /** The loudest moment, 0 to 1. */ top: number; /** The same audio, already loaded. */ local: string }

/** Loads the recording and reads how loud it is in equal slices. Null when it cannot be read. */
async function readSound(url: string): Promise<Sound | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const ctx = new AudioContext();
    const file = await res.blob();
    const audio = await ctx.decodeAudioData(await file.arrayBuffer());
    void ctx.close();
    const sides = Array.from({ length: audio.numberOfChannels }, (_, c) => audio.getChannelData(c));
    const data = sides[0];
    const size = Math.max(1, Math.floor(data.length / BARS));
    const peaks = Array.from({ length: BARS }, (_, i) => {
      let max = 0;
      for (let j = i * size; j < Math.min(data.length, (i + 1) * size); j += 24) for (const side of sides) max = Math.max(max, Math.abs(side[j]));
      return max;
    });
    const top = Math.max(...peaks, 0.01);
    return { peaks: peaks.map((p) => p / top), top, local: URL.createObjectURL(file) };
  } catch {
    return null;
  }
}

/** Plays a call recording or a voicemail. The sound is loaded only when Play is pressed. */
export function Player({ callId, src, seconds, label, onReady }: { callId?: string; /** A sound that is already at hand, such as your own voicemail message. */ src?: string; seconds: number; label: string; onReady?: (toggle: (() => void) | null) => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [stage, setStage] = useState<'idle' | 'loading' | 'failed'>('idle');
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [length, setLength] = useState(seconds);
  const [speed, setSpeed] = useState(1);
  const top = useRef(1);
  const booster = useRef<AudioContext | null>(null);
  const [peaks, setPeaks] = useState<number[] | null>(null);

  const toggle = useCallback(() => {
    const el = audio.current;
    if (url && el) { if (el.paused) void el.play().catch(() => setStage('failed')); else el.pause(); return; }
    setStage('loading');
    const open = async (link: string) => {
      const sound = await readSound(link);
      if (sound) { setPeaks(sound.peaks); top.current = sound.top; }
      setUrl(sound?.local ?? link);
      setStage('idle');
    };
    if (src) { void open(src); return; }
    if (!callId) { setStage('idle'); return; }
    void fetch(`/api/recordings/${callId}/playback`, { credentials: 'same-origin' })
      .then(async (res) => { const d = (await res.json()) as { playback_url?: string }; if (!res.ok || !d.playback_url) throw new Error('no audio'); return d.playback_url; })
      .then(open)
      .catch(() => setStage('failed'));
  }, [url, callId, src]);
  useEffect(() => { onReady?.(toggle); return () => onReady?.(null); }, [onReady, toggle]);
  useEffect(() => { if (audio.current) audio.current.playbackRate = speed; }, [speed, url]);

  useEffect(() => () => { void booster.current?.close(); booster.current = null; }, []);
  useEffect(() => () => { if (url?.startsWith('blob:') && url !== src) URL.revokeObjectURL(url); }, [url, src]);

  /** Phone voicemail is often very quiet. Lift it to a normal level, once per recording. */
  const lift = (el: HTMLAudioElement) => {
    if (booster.current || top.current >= 0.4 || !el.src.startsWith('blob:')) return;
    try {
      const ctx = new AudioContext();
      const gain = ctx.createGain();
      gain.gain.value = Math.min(10, 0.7 / Math.max(top.current, 0.02));
      ctx.createMediaElementSource(el).connect(gain).connect(ctx.destination);
      booster.current = ctx;
    } catch { /* it plays at its own level */ }
  };

  const total = length || seconds || 1;
  const done = Math.min(1, at / total);
  const seek = (share: number) => { if (audio.current && url) { audio.current.currentTime = share * total; setAt(share * total); } };

  return (
    <div className="player">
      <div className="player-row">
        <button type="button" className="player-btn" aria-label={playing ? `Pause ${label}` : `Play ${label}`} onClick={toggle} disabled={stage === 'loading'}>
          {playing ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
        </button>
        <span className="num player-time">{formatDuration(at)}</span>
        <div
          className="wave" data-flat={!peaks} role="slider" tabIndex={url ? 0 : -1} aria-label="Position" aria-valuemin={0} aria-valuemax={Math.round(total)} aria-valuenow={Math.round(at)}
          onClick={(e) => { const box = e.currentTarget.getBoundingClientRect(); seek((e.clientX - box.left) / box.width); }}
          onKeyDown={(e) => { if (e.key === 'ArrowRight') seek(Math.min(1, (at + 5) / total)); else if (e.key === 'ArrowLeft') seek(Math.max(0, (at - 5) / total)); }}
        >
          {peaks ? peaks.map((p, i) => <i key={i} data-on={i / BARS < done} style={{ height: `${Math.max(10, p * 100)}%` }} />) : <u><b style={{ width: `${done * 100}%` }} /></u>}
        </div>
        <span className="num player-time" style={{ textAlign: 'right' }}>{formatDuration(total)}</span>
      </div>
      {url && (
        <div className="player-speed"><span className="mute">Speed</span>
          <div className="seg" role="tablist" aria-label="Speed">{[1, 1.5, 2].map((v) => <button key={v} type="button" role="tab" aria-selected={speed === v} onClick={() => setSpeed(v)}>{v}x</button>)}</div>
        </div>
      )}
      {stage === 'failed' && <div role="alert" className="text-[var(--bad)]">The sound could not be loaded. Try again in a minute.</div>}
      {url && (
        <audio
          ref={audio} src={url} autoPlay onPlay={(e) => { lift(e.currentTarget); setPlaying(true); }} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setAt(0); }}
          onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)} onLoadedMetadata={(e) => { if (Number.isFinite(e.currentTarget.duration)) setLength(e.currentTarget.duration); }}
          onError={() => { setStage('failed'); setUrl(null); }}
        />
      )}
    </div>
  );
}
