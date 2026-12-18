'use client';

import { motion } from 'framer-motion';
import { Pause, Play, Square, Grid3x3 } from 'lucide-react';
import type { ParallelDialSession } from '@/lib/parallel-dial/types';
import type { ParallelDialerState } from '@/hooks/use-parallel-dialer';

interface ParallelSessionBannerProps {
  session: ParallelDialSession;
  state: ParallelDialerState;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
}

export function ParallelSessionBanner({
  session,
  state,
  onPause,
  onResume,
  onStop,
}: ParallelSessionBannerProps) {
  const connectRate = session.total_dialed > 0
    ? Math.round((session.total_connects / session.total_dialed) * 100)
    : 0;

  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      className="flex-shrink-0 border-b border-gd-accent-line overflow-hidden"
      style={{ background: 'rgba(124,58,237,0.08)' }}
    >
      <div className="flex flex-wrap items-center gap-3 px-4 py-2.5">
        <div className="flex items-center gap-2 text-gd-accent-text">
          <Grid3x3 className="h-4 w-4" />
          <span className="text-xs font-bold uppercase tracking-wider">Parallel</span>
          <span className="rounded-full bg-gd-accent-soft px-2 py-0.5 text-[10px] font-semibold text-gd-accent-text">
            {session.lines_count} lines
          </span>
        </div>

        <div className="hidden sm:flex items-center gap-3 text-xs tabular-nums text-gd-fg-muted">
          <span><span className="text-white font-medium">{session.total_batches}</span> batches</span>
          <span className="text-gd-fg-subtle">·</span>
          <span><span className="text-white font-medium">{session.total_connects}</span> connects</span>
          <span className="text-gd-fg-subtle">·</span>
          <span><span className="text-gd-success font-medium">{connectRate}%</span> rate</span>
        </div>

        <div className="ml-auto flex items-center gap-2">
          {state === 'paused' ? (
            <button
              type="button"
              onClick={onResume}
              className="dash-btn-primary min-h-9 px-3! text-xs!"
            >
              <Play className="h-3.5 w-3.5" /> Resume
            </button>
          ) : (
            <button
              type="button"
              onClick={onPause}
              className="dash-btn-ghost min-h-9 px-3! text-xs! font-medium"
            >
              <Pause className="h-3.5 w-3.5" /> Pause
            </button>
          )}
          <button
            type="button"
            onClick={onStop}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-gd-danger/30 bg-gd-danger-soft px-3 text-xs font-medium text-gd-danger hover:bg-gd-danger-soft"
          >
            <Square className="h-3.5 w-3.5" /> End
          </button>
        </div>
      </div>
    </motion.div>
  );
}
