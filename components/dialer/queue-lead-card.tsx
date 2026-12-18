'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import { getAvatarGradient, getInitials } from '@/lib/dialer/avatar-color';
import { getLocalTime } from '@/lib/utils/timezone';
import type { LeadRecord } from '@/lib/dialer/dialer-types';
import { cn } from '@/lib/utils';

const LAST_DISPOSITION_COLOR: Record<string, string> = {
  interested: 'bg-cyan-400',
  meeting_booked: 'bg-violet-400',
  callback: 'bg-cyan-400',
  voicemail: 'bg-gd-line-strong',
  not_interested: 'bg-gd-line-strong',
  dnc: 'bg-violet-300',
  no_answer: 'bg-zinc-500',
};

interface QueueLeadCardProps {
  lead: LeadRecord;
  selected?: boolean;
  lastDisposition?: string | null;
  onClick: () => void;
  index?: number;
}

export function QueueLeadCard({ lead, selected, lastDisposition, onClick, index = 0 }: QueueLeadCardProps) {
  const reduce = useReducedMotion();
  const gradient = getAvatarGradient(lead.id);
  const tz = getLocalTime(lead.phone);

  return (
    <motion.button
      layout
      initial={reduce ? false : { opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index * 0.04, 0.32), ease: [0.22, 1, 0.36, 1] }}
      whileHover={reduce ? undefined : { y: -1 }}
      whileTap={reduce ? undefined : { scale: 0.99 }}
      onClick={onClick}
      className={cn(
        'relative mb-1 w-full flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all duration-200 group outline-none focus-visible:shadow-[var(--gd-ring)]',
        selected
          ? 'border-gd-line-strong bg-gd-raised shadow-gd-1'
          : 'border-transparent hover:bg-gd-hover',
      )}
      aria-selected={selected}
      aria-label={`Select ${lead.name}`}
    >
      {selected && (
        <motion.div
          layoutId="queue-lead-accent"
          className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full bg-gd-accent"
          transition={{ type: 'spring', stiffness: 200, damping: 25 }}
        />
      )}

      <motion.div
        className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full p-[1.5px] text-sm font-semibold text-gd-fg"
        style={{ background: 'linear-gradient(135deg, rgba(139,92,246,0.9), rgba(6,182,212,0.68))' }}
        whileHover={reduce ? undefined : { scale: 1.05 }}
      >
        <span className="relative flex h-full w-full items-center justify-center rounded-full border border-gd-line" style={{ background: gradient.css }}>
          {getInitials(lead.name)}
        </span>
      </motion.div>

      {/* Mission-control queue position — top of the queue gets a numbered badge */}
      {index < 5 && (
        <span className="dialer-queue-pos shrink-0" title={index === 0 ? 'Next up' : `Position ${index + 1} in queue`}>
          {index + 1}
        </span>
      )}

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-sm font-medium text-gd-fg">{lead.name}</span>
          {(lead.ai_score ?? 0) >= 70 && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-gd-accent-line bg-gd-hover px-1.5 py-0.5 text-[9px] font-semibold text-gd-accent-text">
              <span className="h-1.5 w-1.5 rounded-full bg-violet-300" />
              PR
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 truncate text-xs text-gd-fg-muted">
          {lead.company && <span>{lead.company}</span>}
          {lead.company && lead.title && <span>·</span>}
          {lead.title && <span className="truncate">{lead.title}</span>}
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-end gap-1">
        {tz.hasData && (
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[10px] tabular-nums',
              tz.isUnsafe
                ? 'border-gd-info/30 bg-gd-hover text-gd-info'
                : 'border-gd-line bg-gd-hover text-gd-fg-muted',
            )}
          >
            <span className={cn('h-1.5 w-1.5 rounded-full', tz.isUnsafe ? 'bg-cyan-300' : 'bg-gd-line-strong')} />
            {tz.stateAbbr} {tz.time}
          </span>
        )}
        <ChevronRight className="h-3.5 w-3.5 text-gd-fg-subtle transition-colors group-hover:text-gd-fg-muted" />
      </div>

      {lastDisposition && (
        <div
          className={cn(
            'absolute bottom-2.5 right-2 h-1.5 w-1.5 rounded-full',
            LAST_DISPOSITION_COLOR[lastDisposition] ?? 'bg-zinc-500',
          )}
        />
      )}
    </motion.button>
  );
}
