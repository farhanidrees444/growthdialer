import Link from 'next/link';
import { FUNNEL_WINDOWS, type FunnelResult, type FunnelWindow } from '@/lib/logic/funnel';
import { FUNNEL_STEP_MIN_PCT } from '@/lib/logic/metrics';
import { num } from '@/lib/logic/format';
import { cn } from '@/lib/cn';
import { Badge, Empty, Panel } from '@/components/ui';

/** Strict activation funnel with window switch (7/30/90 days). */
export function FunnelPanel({
  funnel,
  windowDays,
  basePath,
  capped,
  id = 'funnel',
}: {
  funnel: FunnelResult | null;
  windowDays: FunnelWindow;
  basePath: string;
  capped?: boolean;
  id?: string;
}) {
  return (
    <Panel
      id={id}
      title="Activation funnel"
      description={`Signups in the last ${windowDays} days, counted only if they reached every earlier step.${capped ? ' Newest 500 signups.' : ''}`}
      actions={
        <div className="flex rounded-md border border-line bg-sunken p-0.5">
          {FUNNEL_WINDOWS.map((w) => (
            <Link
              key={w}
              href={`${basePath}?window=${w}#${id}`}
              scroll={false}
              aria-current={w === windowDays ? 'true' : undefined}
              className={cn(
                'rounded-[5px] px-2 py-0.5 font-mono text-[11px]',
                w === windowDays ? 'bg-raised text-fg' : 'text-subtle hover:text-muted',
              )}
            >
              {w}d
            </Link>
          ))}
        </div>
      }
    >
      {!funnel ? (
        <Empty title="Funnel unavailable">Users could not be read. Check the database env.</Empty>
      ) : funnel.signups === 0 ? (
        <Empty title="No signups in this window" />
      ) : (
        <ol className="space-y-2.5">
          {funnel.steps.map((s, i) => {
            const weak = i > 0 && funnel.steps[i - 1].count >= 5 && s.pctOfPrevious < FUNNEL_STEP_MIN_PCT;
            const biggest = funnel.biggestDropKey === s.key;
            return (
              <li key={s.key}>
                <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                  <span className="flex items-center gap-2 text-fg">
                    <span className="font-mono text-[10.5px] text-subtle">{i + 1}</span>
                    {s.label}
                    {biggest && <Badge tone="warn">biggest drop</Badge>}
                  </span>
                  <span className="font-mono text-[12px] text-muted tnum">
                    {num(s.count)}
                    <span className="ml-2 text-subtle">{s.pctOfSignups}%</span>
                    {i > 0 && <span className={cn('ml-2', weak ? 'text-warn' : 'text-subtle')}>↳ {s.pctOfPrevious}%</span>}
                  </span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-raised">
                  <div
                    className={cn('h-full rounded-full', weak ? 'bg-warn' : 'bg-accent')}
                    style={{ width: `${Math.max(s.count > 0 ? 1.5 : 0, s.pctOfSignups)}%`, opacity: 1 - i * 0.08 }}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}
