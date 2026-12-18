'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, Mic, MicOff, RotateCcw } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useWebPhone } from '@/contexts/webphone-context';
import { useSiteTheme } from '@/components/theme/site-theme';
import { hasPassedMicCheck, markMicCheckPassed } from '@/lib/onboarding/mic-check-storage';
import { cn } from '@/lib/utils';

type Phase = 'idle' | 'requesting' | 'listening' | 'passed' | 'denied' | 'no_device' | 'error';

/** RMS level (0–1) above which we count the user as "heard". */
const HEARD_THRESHOLD = 0.06;
/** Frames above threshold needed to pass (~0.25s at 60fps) — ignores single clicks. */
const HEARD_FRAMES = 15;

const PERMISSION_COPY: Record<string, { label: string; tone: 'ok' | 'warn' | 'bad' | 'muted' }> = {
  granted: { label: 'Allowed', tone: 'ok' },
  denied: { label: 'Blocked', tone: 'bad' },
  unknown: { label: 'Not asked yet', tone: 'muted' },
};

export interface MicCheckProps {
  /** Called once when the user's voice is detected. */
  onPassed?: () => void;
  className?: string;
}

/**
 * Microphone check: requests permission, shows a live input level meter and
 * marks the check passed once speech is detected. Stores the result in
 * localStorage (per browser). Audio never leaves the device.
 */
export function MicCheck({ onPassed, className }: MicCheckProps) {
  const { isDark } = useSiteTheme();
  const { micPermission, requestMicPermission } = useWebPhone();
  const [phase, setPhase] = useState<Phase>(() => (hasPassedMicCheck() ? 'passed' : 'idle'));
  const [level, setLevel] = useState(0);
  const [deviceLabel, setDeviceLabel] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const heardFramesRef = useRef(0);
  const passedRef = useRef(false);
  const onPassedRef = useRef(onPassed);
  useEffect(() => { onPassedRef.current = onPassed; }, [onPassed]);

  const stop = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setStreaming(false);
    const ctx = ctxRef.current;
    ctxRef.current = null;
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => {});
  }, []);

  useEffect(() => stop, [stop]);

  const start = useCallback(async () => {
    stop();
    passedRef.current = false;
    heardFramesRef.current = 0;
    setLevel(0);
    setPhase('requesting');

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setPhase('error');
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'SecurityError') setPhase('denied');
      else if (name === 'NotFoundError' || name === 'OverconstrainedError') setPhase('no_device');
      else setPhase('error');
      return;
    }

    streamRef.current = stream;
    setStreaming(true);
    setDeviceLabel(stream.getAudioTracks()[0]?.label || null);
    // Keep the shared voice context's permission state in sync (instant once granted).
    if (micPermission !== 'granted') void requestMicPermission();

    const AudioCtx: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      // No Web Audio — permission alone is the best signal we have.
      passedRef.current = true;
      markMicCheckPassed();
      setPhase('passed');
      stop();
      onPassedRef.current?.();
      return;
    }

    const ctx = new AudioCtx();
    ctxRef.current = ctx;
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    setPhase('listening');

    let lastPaint = 0;
    const tick = (t: number) => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i += 1) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / buf.length);

      if (rms > HEARD_THRESHOLD) heardFramesRef.current += 1;
      if (!passedRef.current && heardFramesRef.current >= HEARD_FRAMES) {
        passedRef.current = true;
        markMicCheckPassed();
        setPhase('passed');
        onPassedRef.current?.();
      }

      // Repaint ~20fps; scale so normal speech fills most of the bar.
      if (t - lastPaint > 50) {
        lastPaint = t;
        setLevel(Math.min(1, rms * 6));
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [micPermission, requestMicPermission, stop]);

  const permission = PERMISSION_COPY[micPermission] ?? PERMISSION_COPY.unknown;
  const permissionToneClass = {
    ok: isDark ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300' : 'border-emerald-600/25 bg-emerald-500/10 text-emerald-700',
    warn: isDark ? 'border-amber-500/25 bg-amber-500/10 text-amber-300' : 'border-amber-600/25 bg-amber-500/10 text-amber-700',
    bad: isDark ? 'border-rose-500/25 bg-rose-500/10 text-rose-300' : 'border-rose-600/25 bg-rose-500/10 text-rose-700',
    muted: isDark ? 'border-white/[0.08] bg-white/[0.04] text-slate-400' : 'border-zinc-950/10 bg-zinc-950/[0.03] text-zinc-500',
  }[permission.tone];

  const live = streaming && (phase === 'listening' || phase === 'passed');
  const pct = Math.round(level * 100);
  const muted = isDark ? 'text-slate-400' : 'text-zinc-500';

  const statusText: Record<Phase, string> = {
    idle: 'Click “Start mic test”, then say a few words.',
    requesting: 'Waiting for microphone permission…',
    listening: 'Listening — say “Hello, this is a test”.',
    passed: 'We can hear you. Your microphone is ready for calls.',
    denied: 'Microphone access is blocked. Click the lock icon in your address bar, allow the microphone, then try again.',
    no_device: 'No microphone found. Plug in a headset or check your system sound settings.',
    error: 'Your browser couldn’t start the microphone. Try Chrome or Edge, then retry.',
  };

  return (
    <div className={cn('space-y-4', className)}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={muted}>Browser permission:</span>
        <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 font-semibold', permissionToneClass)}>
          {permission.label}
        </span>
        {deviceLabel && (
          <span className={cn('min-w-0 truncate', muted)} title={deviceLabel}>
            · {deviceLabel}
          </span>
        )}
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span id="mic-level-label" className={cn('font-medium', isDark ? 'text-slate-300' : 'text-zinc-700')}>
            Input level
          </span>
          <span className={cn('tabular-nums', muted)} aria-hidden>
            {live ? `${pct}%` : '—'}
          </span>
        </div>
        <div
          role="meter"
          aria-labelledby="mic-level-label"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={live ? pct : 0}
          className={cn('h-2.5 overflow-hidden rounded-full', isDark ? 'bg-white/[0.06]' : 'bg-zinc-950/[0.07]')}
        >
          <div
            className={cn(
              'h-full rounded-full transition-[width] duration-75',
              phase === 'passed'
                ? 'bg-gradient-to-r from-emerald-500 to-emerald-400'
                : 'bg-gradient-to-r from-violet-500 via-violet-400 to-cyan-400',
            )}
            style={{ width: `${live ? Math.max(2, pct) : 0}%` }}
          />
        </div>
      </div>

      <p
        role="status"
        aria-live="polite"
        className={cn(
          'flex items-start gap-2 text-sm leading-relaxed',
          phase === 'passed'
            ? isDark ? 'text-emerald-300' : 'text-emerald-700'
            : phase === 'denied' || phase === 'no_device' || phase === 'error'
              ? isDark ? 'text-rose-300' : 'text-rose-700'
              : muted,
        )}
      >
        {phase === 'passed' && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
        {(phase === 'denied' || phase === 'no_device') && <MicOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />}
        {statusText[phase]}
      </p>

      <div className="flex flex-wrap gap-2">
        {phase === 'listening' ? (
          <button
            type="button"
            onClick={() => { stop(); setPhase(passedRef.current ? 'passed' : 'idle'); setLevel(0); }}
            className={cn(
              'inline-flex min-h-9 items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60',
              isDark ? 'border-white/[0.1] bg-white/[0.05] text-zinc-200 hover:bg-white/[0.08]' : 'border-zinc-950/10 bg-white text-zinc-700 shadow-sm hover:bg-zinc-50',
            )}
          >
            Stop test
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void start()}
            disabled={phase === 'requesting'}
            className={cn(
              'inline-flex min-h-9 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60 disabled:opacity-60',
              isDark ? 'bg-white text-zinc-950 hover:bg-zinc-100' : 'bg-zinc-950 text-white hover:bg-zinc-800',
            )}
          >
            {phase === 'requesting' ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : phase === 'idle' ? (
              <Mic className="h-4 w-4" aria-hidden />
            ) : (
              <RotateCcw className="h-4 w-4" aria-hidden />
            )}
            {phase === 'idle' || phase === 'requesting' ? 'Start mic test' : 'Test again'}
          </button>
        )}
      </div>

      <p className={cn('text-[11px]', isDark ? 'text-slate-500' : 'text-zinc-400')}>
        Audio stays in your browser — nothing is recorded during this test.
      </p>
    </div>
  );
}

export function MicCheckDialog({
  open,
  onOpenChange,
  onPassed,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPassed?: () => void;
}) {
  const { isDark } = useSiteTheme();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          'sm:max-w-md',
          isDark ? 'border-white/10 bg-[oklch(0.09_0.006_285)]' : 'border-zinc-950/10 bg-white',
        )}
      >
        <DialogHeader>
          <DialogTitle className="font-display flex items-center gap-2">
            <Mic className={cn('h-5 w-5', isDark ? 'text-violet-300' : 'text-violet-600')} aria-hidden />
            Test your microphone
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Make sure prospects can hear you before your first call.
          </DialogDescription>
        </DialogHeader>
        {/* Mounted only while open so the mic is released when the dialog closes. */}
        {open && <MicCheck onPassed={onPassed} />}
      </DialogContent>
    </Dialog>
  );
}
