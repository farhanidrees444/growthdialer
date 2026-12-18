'use client';

import { useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Zap, Grid3x3, TrendingUp, Users, PhoneCall, Upload } from 'lucide-react';
import { PremiumEmptyState } from '@/components/ui/premium-empty-state';
import { useLeads } from '@/contexts/leads-context';

interface BrowseStageProps {
  queueCount: number;
  hotCount: number;
  callbackCount: number;
  onStartPowerDial: () => void;
  onStartParallelDial?: () => void;
  onOpenManualDial?: () => void;
}

function getContextualSubtitle(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Your queue is ready for the morning session.';
  if (hour < 17) return 'Keep momentum — connect rate improves after lunch.';
  return 'Prioritize callbacks and hot leads in the final block.';
}

const STAGGER = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.08, delayChildren: 0.05 },
  },
};

const ITEM = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] as const } },
};

export function BrowseStage({
  queueCount,
  hotCount,
  callbackCount,
  onStartPowerDial,
  onStartParallelDial,
  onOpenManualDial,
}: BrowseStageProps) {
  const subtitle = useMemo(() => getContextualSubtitle(), []);
  const { setImportOpen } = useLeads();
  const reduce = useReducedMotion();

  if (queueCount === 0) {
    return (
      <div className="flex h-full w-full items-center justify-center p-6">
        <PremiumEmptyState
          icon={Upload}
          scene="dialer"
          title="No leads in queue"
          description="Import leads to build a calling queue, or place a one-off manual call. Claim a caller ID first if outbound calling is not ready."
          primaryAction={{ label: 'Import leads', onClick: () => setImportOpen(true) }}
          secondaryAction={onOpenManualDial ? { label: 'Manual dial', onClick: onOpenManualDial } : undefined}
          tertiaryAction={{ label: 'Claim caller ID', href: '/numbers' }}
          features={[
            { icon: PhoneCall, label: 'Manual calls' },
            { icon: Zap, label: 'Power sessions' },
            { icon: Grid3x3, label: 'Parallel lines' },
          ]}
        />
      </div>
    );
  }

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={reduce ? undefined : { opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="flex h-full w-full flex-col items-center justify-center px-4 py-8 sm:px-6"
    >
      <motion.div
        variants={reduce ? undefined : STAGGER}
        initial={reduce ? false : 'hidden'}
        animate="show"
        className="w-full max-w-[520px] space-y-6"
      >
        <motion.div variants={ITEM}>
          <h2 className="font-display text-[24px] font-semibold tracking-[-0.02em] text-gd-fg">Ready to dial</h2>
          <p className="mt-1 text-[14px] leading-relaxed text-gd-fg-muted">{subtitle}</p>
        </motion.div>

        <motion.dl variants={ITEM} className="grid grid-cols-3 overflow-hidden rounded-gd-lg border border-gd-line bg-gd-panel shadow-gd-1">
          <QueueStat icon={Users} label="In queue" value={queueCount} />
          <QueueStat icon={TrendingUp} label="Hot leads" value={hotCount} />
          <QueueStat icon={PhoneCall} label="Callbacks due" value={callbackCount} />
        </motion.dl>

        <motion.div variants={ITEM} className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={onStartPowerDial}
            className="group flex items-start gap-3 rounded-gd-lg border border-gd-accent-line bg-gd-accent-soft p-4 text-left outline-none transition-colors hover:border-gd-accent focus-visible:shadow-[var(--gd-ring)]"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-gd-md bg-gd-accent text-gd-accent-fg">
              <Zap className="h-4 w-4" aria-hidden />
            </span>
            <span>
              <span className="block text-[14px] font-semibold text-gd-fg">Start power dial</span>
              <span className="mt-0.5 block text-[12.5px] leading-snug text-gd-fg-muted">Auto-dial the queue one lead at a time.</span>
            </span>
          </button>
          {onStartParallelDial && (
            <button
              type="button"
              onClick={onStartParallelDial}
              className="group flex items-start gap-3 rounded-gd-lg border border-gd-line bg-gd-panel p-4 text-left shadow-gd-1 outline-none transition-colors hover:border-gd-line-strong hover:bg-gd-raised focus-visible:shadow-[var(--gd-ring)]"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-gd-md border border-gd-line bg-gd-raised text-gd-fg-muted">
                <Grid3x3 className="h-4 w-4" aria-hidden />
              </span>
              <span>
                <span className="block text-[14px] font-semibold text-gd-fg">Parallel dial</span>
                <span className="mt-0.5 block text-[12.5px] leading-snug text-gd-fg-muted">Ring several leads, connect the first answer.</span>
              </span>
            </button>
          )}
        </motion.div>
        <motion.p variants={ITEM} className="text-[12.5px] text-gd-fg-subtle">
          Or pick a lead from the queue to preview before calling.
        </motion.p>
      </motion.div>
    </motion.div>
  );
}

function QueueStat({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Users;
  label: string;
  value: number;
}) {
  return (
    <div className="border-r border-gd-line px-4 py-3.5 last:border-r-0">
      <dt className="flex items-center gap-1.5 text-[12px] font-medium text-gd-fg-subtle">
        <Icon className="h-3.5 w-3.5" aria-hidden />
        {label}
      </dt>
      <dd className="mt-1.5 font-display text-[24px] font-semibold leading-none tabular-nums text-gd-fg">{value}</dd>
    </div>
  );
}
