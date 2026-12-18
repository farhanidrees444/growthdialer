'use client';

import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { WorkflowIllustration } from '@/components/ui/workflow-illustration';
import type { WorkflowScene, SceneAccent } from '@/lib/ui/workflow-scenes';

interface Action {
  label: string;
  href?: string;
  onClick?: () => void;
  variant?: 'primary' | 'secondary';
}

interface FeatureChip {
  icon: LucideIcon;
  label: string;
}

interface PremiumEmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  primaryAction?: Action;
  secondaryAction?: Action;
  tertiaryAction?: Action;
  features?: FeatureChip[];
  compact?: boolean;
  className?: string;
  accent?: SceneAccent;
  scene?: WorkflowScene;
}

function ActionButton({ action, primary }: { action: Action; primary?: boolean }) {
  const className = cn(
    'inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-gd-md px-4 text-[13px] font-medium outline-none transition-colors focus-visible:shadow-[var(--gd-ring)]',
    primary
      ? 'bg-gd-accent text-gd-accent-fg shadow-gd-1 hover:bg-gd-accent-hover'
      : 'border border-gd-line-strong bg-gd-panel text-gd-fg-muted shadow-gd-1 hover:bg-gd-raised hover:text-gd-fg',
  );

  if (action.href) {
    return (
      <Link href={action.href} className={className}>
        {action.label}
      </Link>
    );
  }

  return (
    <button type="button" onClick={action.onClick} className={className}>
      {action.label}
    </button>
  );
}

/**
 * Empty state: what this place is for, and the one action that fills it.
 * Calm by design — a single tile, a sentence, and a primary action.
 */
export function PremiumEmptyState({
  icon: Icon,
  title,
  description,
  primaryAction,
  secondaryAction,
  tertiaryAction,
  features,
  compact = false,
  className,
  accent = 'violet',
  scene,
}: PremiumEmptyStateProps) {
  const reduce = useReducedMotion();

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'relative mx-auto flex w-full flex-col items-center justify-center rounded-gd-lg border border-dashed border-gd-line-strong bg-gd-panel/60 px-6 text-center',
        compact ? 'max-w-md py-10' : 'max-w-2xl py-14 sm:py-16',
        className,
      )}
    >
      <WorkflowIllustration
        scene={scene}
        accent={accent}
        icon={Icon}
        compact={compact}
        className={compact ? 'mb-4' : 'mb-6'}
      />

      <h2 className={cn('font-semibold tracking-tight text-gd-fg', compact ? 'text-sm' : 'text-lg')}>
        {title}
      </h2>
      <p className={cn('mt-1.5 max-w-md leading-relaxed text-gd-fg-muted', compact ? 'text-xs' : 'text-[13.5px]')}>
        {description}
      </p>

      {features && features.length > 0 && (
        <ul className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          {features.map(({ icon: FIcon, label }) => (
            <li key={label} className="flex items-center gap-1.5 text-xs text-gd-fg-subtle">
              <FIcon className="h-3.5 w-3.5 text-gd-fg-subtle" aria-hidden />
              {label}
            </li>
          ))}
        </ul>
      )}

      {(primaryAction || secondaryAction || tertiaryAction) && (
        <div className={cn('flex flex-wrap items-center justify-center gap-2', compact ? 'mt-5' : 'mt-7')}>
          {primaryAction && <ActionButton action={primaryAction} primary />}
          {secondaryAction && <ActionButton action={{ ...secondaryAction, variant: 'secondary' }} />}
          {tertiaryAction && <ActionButton action={{ ...tertiaryAction, variant: 'secondary' }} />}
        </div>
      )}
    </motion.div>
  );
}

/** Alias: the canonical name for new code. */
export { PremiumEmptyState as EmptyState };
