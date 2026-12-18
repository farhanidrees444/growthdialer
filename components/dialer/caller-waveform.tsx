'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { useCallAudio } from '@/hooks/use-call-audio';
import { cn } from '@/lib/utils';

interface CallerWaveformProps {
  active: boolean;
  className?: string;
}

/** Live audio level meter. Bars use the accent while audio flows, a neutral line otherwise. */
export function CallerWaveform({ active, className }: CallerWaveformProps) {
  const { bars } = useCallAudio(active);
  const reduce = useReducedMotion();

  return (
    <div
      className={cn('relative flex w-full items-center justify-center gap-[3px] px-1', className)}
      style={{ height: 48 }}
      role="img"
      aria-label={active ? 'Audio is flowing' : 'No audio'}
    >
      {bars.map((height, i) => (
        <motion.div
          key={i}
          className={cn('flex-1 rounded-full', active ? 'bg-gd-accent' : 'bg-gd-line-strong')}
          animate={{
            height: Math.max(3, Math.min(48, height * 0.6)),
            opacity: active ? 0.55 + Math.min(0.45, height / 160) : 1,
          }}
          transition={reduce ? { duration: 0 } : { duration: 0.08, ease: 'easeOut' }}
          style={{ minWidth: 2 }}
        />
      ))}
    </div>
  );
}
