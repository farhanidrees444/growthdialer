'use client';

import { cn } from '@/lib/utils';

interface DialerSurfaceProps {
  children: React.ReactNode;
  className?: string;
  variant?: 'default' | 'violet' | 'live' | 'success';
  glow?: boolean;
}

const VARIANT_BORDER: Record<NonNullable<DialerSurfaceProps['variant']>, string> = {
  default: 'border-gd-line bg-gd-hover',
  violet: 'border-gd-accent-line bg-gd-accent-soft',
  live: 'border-gd-info/30 bg-gd-info-soft',
  success: 'border-gd-success/30 bg-gd-success-soft',
};

export function DialerSurface({
  children,
  className,
  variant = 'default',
  glow = false,
}: DialerSurfaceProps) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl border backdrop-blur-xl',
        VARIANT_BORDER[variant],
        glow && 'shadow-lg shadow-primary/10',
        className,
      )}
    >
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/[0.04] via-transparent to-transparent" />
      <div className="relative">{children}</div>
    </div>
  );
}
