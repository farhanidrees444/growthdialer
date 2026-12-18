'use client';

import { LayoutGrid, List } from 'lucide-react';
import { cn } from '@/lib/utils';

export type ViewMode = 'grid' | 'table';

interface Props {
  value: ViewMode;
  onChange: (v: ViewMode) => void;
}

export function ViewToggle({ value, onChange }: Props) {
  return (
    <div className={cn(
      'flex items-center gap-0.5 rounded-xl border p-0.5',
      'border-gd-line bg-gd-hover',
    )}>
      {([
        { mode: 'grid' as const, Icon: LayoutGrid, label: 'Grid' },
        { mode: 'table' as const, Icon: List, label: 'Table' },
      ] as const).map(({ mode, Icon, label }) => (
        <button
          key={mode}
          type="button"
          onClick={() => onChange(mode)}
          aria-label={`${label} view`}
          className={cn(
            'flex h-7 w-7 items-center justify-center rounded-lg transition-all duration-200',
            value === mode
              ? 'border border-gd-success/30 bg-gd-success-soft text-gd-success shadow-gd-2'
              : 'text-gd-fg-subtle hover:text-gd-fg-muted',
          )}
        >
          <Icon className="h-3.5 w-3.5" />
        </button>
      ))}
    </div>
  );
}
