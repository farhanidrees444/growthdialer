'use client';

import { motion, useReducedMotion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { WorkflowScene, SceneAccent } from '@/lib/ui/workflow-scenes';
import { WorkflowSceneMotion } from '@/components/ui/workflow-scene-motion';

interface WorkflowIllustrationProps {
  scene?: WorkflowScene;
  accent?: SceneAccent;
  icon?: LucideIcon;
  compact?: boolean;
  className?: string;
}

export function WorkflowIllustration({
  scene,
  icon: Icon,
  compact = false,
  className,
}: WorkflowIllustrationProps) {
  const reduce = useReducedMotion();

  const boxSize = compact ? 'h-[64px] w-[64px]' : 'h-[96px] w-[96px]';
  const innerSize = compact ? 'h-[52px] w-[52px]' : 'h-[80px] w-[80px]';

  return (
    <div className={cn('relative flex items-center justify-center', className)}>
      <motion.div
        className={cn('relative', boxSize)}
        initial={reduce ? false : { scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      >
        <div
          className={cn(
            'relative flex items-center justify-center overflow-hidden rounded-gd-xl border border-gd-line bg-gd-raised shadow-gd-1',
            boxSize,
          )}
        >
          {scene ? (
            <div className={cn('relative', innerSize)}>
              <WorkflowSceneMotion scene={scene} />
            </div>
          ) : Icon ? (
            <Icon className={cn(compact ? 'h-6 w-6' : 'h-8 w-8', 'text-gd-fg-subtle')} strokeWidth={1.6} />
          ) : (
            <div className={cn('rounded-full bg-gd-accent-soft', compact ? 'h-10 w-10' : 'h-14 w-14')} />
          )}
        </div>
      </motion.div>
    </div>
  );
}
