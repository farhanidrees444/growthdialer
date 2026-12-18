import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SectionCardProps {
  title?: React.ReactNode;
  description?: React.ReactNode;
  icon?: LucideIcon;
  /** Right-aligned controls in the header row. */
  actions?: React.ReactNode;
  /** Remove body padding (tables, lists that run edge to edge). */
  flush?: boolean;
  className?: string;
  bodyClassName?: string;
  children?: React.ReactNode;
  as?: 'section' | 'div' | 'article';
  id?: string;
}

/**
 * The standard content container: panel surface, 1px line, optional header.
 * Use for every grouped block of content so radii, padding and depth match.
 */
export function SectionCard({
  title,
  description,
  icon: Icon,
  actions,
  flush = false,
  className,
  bodyClassName,
  children,
  as: Tag = 'section',
  id,
}: SectionCardProps) {
  const hasHeader = Boolean(title || actions);
  return (
    <Tag
      id={id}
      className={cn('overflow-hidden rounded-gd-lg border border-gd-line bg-gd-panel shadow-gd-1', className)}
    >
      {hasHeader && (
        <div
          className={cn(
            'flex items-start justify-between gap-3 px-4 pt-3.5',
            flush ? 'border-b border-gd-line pb-3' : 'pb-0',
          )}
        >
          <div className="flex min-w-0 items-start gap-2.5">
            {Icon && <Icon className="mt-0.5 h-4 w-4 shrink-0 text-gd-fg-subtle" aria-hidden />}
            <div className="min-w-0">
              {title && <h2 className="text-[14px] font-semibold leading-snug text-gd-fg">{title}</h2>}
              {description && <p className="mt-0.5 text-[12.5px] leading-relaxed text-gd-fg-subtle">{description}</p>}
            </div>
          </div>
          {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
        </div>
      )}
      <div className={cn(!flush && 'p-4', bodyClassName)}>{children}</div>
    </Tag>
  );
}
