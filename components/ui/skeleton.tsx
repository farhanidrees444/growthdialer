import { cn } from '@/lib/utils';

/** Base shimmer block. Respects prefers-reduced-motion via .dash-skeleton. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('dash-skeleton', className)} aria-hidden />;
}

/** Placeholder for a list/table: header row + N rows with avatar + two lines. */
export function TableSkeleton({ rows = 6, className }: { rows?: number; className?: string }) {
  return (
    <div
      className={cn('overflow-hidden rounded-gd-lg border border-gd-line bg-gd-panel', className)}
      role="status"
      aria-label="Loading"
    >
      <div className="flex h-9 items-center gap-6 border-b border-gd-line px-4">
        <Skeleton className="h-2.5 w-24" />
        <Skeleton className="h-2.5 w-16" />
        <Skeleton className="ml-auto h-2.5 w-12" />
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex h-14 items-center gap-3 border-b border-gd-line px-4 last:border-0">
          <Skeleton className="h-7 w-7 rounded-full" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3 w-40 max-w-[60%]" />
            <Skeleton className="h-2.5 w-24 max-w-[40%]" />
          </div>
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/** Placeholder for a row of KPI tiles. */
export function StatTilesSkeleton({ count = 4, className }: { count?: number; className?: string }) {
  return (
    <div className={cn('grid grid-cols-2 gap-3 lg:grid-cols-4', className)} aria-hidden>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-gd-lg border border-gd-line bg-gd-panel p-4">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="mt-3 h-7 w-16" />
          <Skeleton className="mt-3 h-2.5 w-24" />
        </div>
      ))}
    </div>
  );
}
