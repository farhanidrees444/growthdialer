import { cn } from '@/lib/utils';

interface SurfaceCardProps {
  children: React.ReactNode;
  className?: string;
  variant?: 'default' | 'violet' | 'live' | 'success' | 'amber';
  /** @deprecated kept for API compatibility; depth comes from tokens now. */
  glow?: boolean;
  as?: 'div' | 'section' | 'article';
}

const VARIANT: Record<NonNullable<SurfaceCardProps['variant']>, string> = {
  default: 'border-gd-line bg-gd-panel',
  violet: 'border-gd-accent-line bg-gd-accent-soft',
  live: 'border-gd-info/30 bg-gd-info-soft',
  success: 'border-gd-success/30 bg-gd-success-soft',
  amber: 'border-gd-warn/30 bg-gd-warn-soft',
};

/** Tinted or neutral container. Static: no entrance animation, no hover lift. */
export function SurfaceCard({
  children,
  className,
  variant = 'default',
  as: Tag = 'div',
}: SurfaceCardProps) {
  return (
    <Tag className={cn('relative rounded-gd-lg border shadow-gd-1', VARIANT[variant], className)}>
      {children}
    </Tag>
  );
}
