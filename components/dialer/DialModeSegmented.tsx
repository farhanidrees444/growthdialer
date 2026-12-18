'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { Phone, Zap, Grid3x3 } from 'lucide-react';
import { cn } from '@/lib/utils';

export type DialMode = 'manual' | 'power' | 'parallel';

interface DialModeSegmentedProps {
  mode: DialMode;
  onModeChange?: (mode: DialMode) => void;
  onStartPowerDial: () => void;
  onStartParallelDial?: () => void;
  disabled?: boolean;
  parallelActive?: boolean;
  powerActive?: boolean;
  className?: string;
}

const SEGMENTS: {
  id: DialMode;
  label: string;
  Icon: typeof Phone;
  activeGradient: string;
}[] = [
  { id: 'manual', label: 'Manual', Icon: Phone, activeGradient: 'from-white/[0.10] to-white/[0.045]' },
  { id: 'power', label: 'Power', Icon: Zap, activeGradient: 'from-violet-600/90 to-violet-500/80' },
  { id: 'parallel', label: 'Parallel', Icon: Grid3x3, activeGradient: 'from-cyan-600/80 to-violet-600/70' },
];

export default function DialModeSegmented({
  mode,
  onModeChange,
  onStartPowerDial,
  onStartParallelDial,
  disabled = false,
  parallelActive = false,
  powerActive = false,
  className,
}: DialModeSegmentedProps) {
  const reduce = useReducedMotion();

  const handleClick = (id: DialMode) => {
    if (disabled) return;
    onModeChange?.(id);
    if (id === 'power' && !powerActive) onStartPowerDial();
    if (id === 'parallel' && !parallelActive) onStartParallelDial?.();
  };

  return (
    <div
      className={cn(
        'relative inline-flex w-full max-w-md gap-0.5 rounded-gd-md border border-gd-line bg-gd-sunken p-0.5',
        className,
      )}
      role="tablist"
      aria-label="Dial mode"
    >
      {SEGMENTS.map(({ id, label, Icon }) => {
        const isActive =
          mode === id || (id === 'power' && powerActive) || (id === 'parallel' && parallelActive);
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={isActive}
            disabled={disabled}
            onClick={() => handleClick(id)}
            className={cn(
              'relative flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[6px] px-3 text-[12.5px] font-medium outline-none transition-colors duration-150 focus-visible:shadow-[var(--gd-ring)]',
              disabled && 'cursor-not-allowed opacity-50',
              !isActive && 'text-gd-fg-subtle hover:text-gd-fg',
              isActive && 'text-gd-fg',
            )}
          >
            {isActive && (
              <motion.span
                layoutId="dial-mode-pill"
                className="absolute inset-0 rounded-[6px] border border-gd-line bg-gd-panel shadow-gd-1"
                transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 40 }}
              />
            )}
            <span className="relative z-10 flex items-center gap-1.5">
              <Icon className={cn('h-3.5 w-3.5 shrink-0', isActive && id !== 'manual' && 'text-gd-accent-text')} aria-hidden />
              <span className="truncate">{label}</span>
              {id === 'power' && powerActive && <span className="dash-live-dot ml-0.5 scale-75" aria-label="running" />}
              {id === 'parallel' && parallelActive && <span className="dash-live-dot ml-0.5 scale-75" aria-label="running" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
