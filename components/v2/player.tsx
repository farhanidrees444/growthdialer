'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { formatDuration } from '@/lib/v2/call-view';

const BARS = 72;

/** The loudness of the recording in equal slices, read from the audio itself. Null when it cannot be read. */
async function readPeaks(url: string): Promise<number[] | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const ctx = new AudioContext();
    const audio = await ctx.decodeAudioData(await res.arrayBuffer());
    void ctx.close();
    const data = audio.getChannelData(0);
    const size = Math.max(1, Math.floor(data.length / BARS));
    const peaks = Array.from({ length: BARS }, (_, i) => {
      let max = 0;
      for (let j = i * size; j < Math.min(data.length, (i + 1) * size); j += 24) max = Math.max(max, Math.abs(data[j]));
      return max;
    });
    const top = Math.max(...peaks, 0.01);
    return peaks.map((p) => p / top);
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
  const [peaks, setPeaks] = useState<number[] | null>(null);

  const toggle = useCallback(() => {
    const el = audio.current;
    if (url && el) { if (el.paused) void el.play().catch(() => setStage('failed')); else el.pause(); return; }
    if (src) { setUrl(src); void readPeaks(src).then(setPeaks); return; }
    if (!callId) return;
    setStage('loading');
    void fetch(`/api/recordings/${callId}/playback`, { credentials: 'same-origin' })
      .then(async (res) => { const d = (await res.json()) as { playback_url?: string }; if (!res.ok || !d.playback_url) throw new Error('no audio'); return d.playback_url; })
      .then((link) => { setUrl(link); setStage('idle'); void readPeaks(link).then(setPeaks); })
      .catch(() => setStage('failed'));
  }, [url, callId, src]);
  useEffect(() => { onReady?.(toggle); return () => onReady?.(null); }, [onReady, toggle]);
  useEffect(() => { if (audio.current) audio.current.playbackRate = speed; }, [speed, url]);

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
          ref={audio} src={url} autoPlay onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setAt(0); }}
          onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)} onLoadedMetadata={(e) => { if (Number.isFinite(e.currentTarget.duration)) setLength(e.currentTarget.duration); }}
          onError={() => { setStage('failed'); setUrl(null); }}
        />
      )}
    </div>
  );
}
