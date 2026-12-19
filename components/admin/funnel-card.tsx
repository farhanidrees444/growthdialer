import Link from 'next/link';
import { Filter } from 'lucide-react';
import { SectionCard } from '@/components/ui/section-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { FUNNEL_WINDOWS, type FunnelResult } from '@/lib/admin/funnel';
import { FUNNEL_STEP_MIN_PCT } from '@/lib/admin/metrics';
import { num } from '@/lib/admin/format';
import { cn } from '@/lib/utils';

function WindowToggle({ value, basePath }: { value: number; basePath: string }) {
  return (
    <div role="group" aria-label="Funnel signup window" className="inline-flex gap-0.5 rounded-gd-md border border-gd-line bg-gd-sunken p-0.5">
      {FUNNEL_WINDOWS.map((days) => {
        const active = value === days;
        return (
          <Link
            key={days}
            href={`${basePath}?window=${days}#funnel`}
            scroll={false}
            aria-current={active ? 'true' : undefined}
            className={cn(
              'inline-flex h-7 items-center rounded-[6px] px-2.5 text-xs font-medium outline-none transition-colors focus-visible:shadow-[var(--gd-ring)]',
              active ? 'bg-gd-panel text-gd-fg shadow-gd-1' : 'text-gd-fg-subtle hover:text-gd-fg',
            )}
          >
            {days}d
          </Link>
        );
      })}
    </div>
  );
}

/** Signup → activation → paid funnel (strict order). */
export function FunnelCard({
  funnel,
  windowDays,
  capped,
  basePath,
}: {
  funnel: FunnelResult | null;
  windowDays: number;
  capped: boolean;
  basePath: string;
}) {
  return (
    <SectionCard
      id="funnel"
      title="Signup → activation funnel"
      icon={Filter}
      description={`Users who signed up in the last ${windowDays} days. Strict order: a step counts only people who also reached every step before it.`}
      actions={<WindowToggle value={windowDays} basePath={basePath} />}
      className="scroll-mt-28"
    >
      {!funnel ? (
        <p className="text-[13px] text-gd-fg-subtle">Signup data is unavailable right now.</p>
      ) : funnel.signups === 0 ? (
        <p className="text-[13px] text-gd-fg-subtle">No signups in the last {windowDays} days.</p>
      ) : (
        <div className="space-y-2.5">
          {funnel.steps.map((step, i) => {
            const worst = funnel.biggestDropKey === step.key;
            const weak = i > 0 && funnel.steps[i - 1].count >= 5 && step.pctOfPrevious < FUNNEL_STEP_MIN_PCT;
            return (
              <div
                key={step.key}
                className={cn(
                  'rounded-gd-md border px-3 py-2.5',
                  worst ? 'border-gd-danger/40 bg-gd-danger-soft' : 'border-gd-line bg-gd-raised/40',
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="w-5 text-right font-mono text-[11px] text-gd-fg-subtle">{i + 1}</span>
                    <span className="text-[13.5px] font-medium text-gd-fg">{step.label}</span>
                    {worst && <StatusBadge tone="danger">Biggest drop</StatusBadge>}
                    {!worst && weak && <StatusBadge tone="warn">Under {FUNNEL_STEP_MIN_PCT}%</StatusBadge>}
                  </div>
                  <div className="flex items-center gap-4 text-[12.5px] tabular-nums text-gd-fg-muted">
                    <span className="font-semibold text-gd-fg">{num(step.count)}</span>
                    <span>{step.pctOfSignups}% of signups</span>
                    {i > 0 && (
                      <span className={cn(worst && 'text-gd-danger')}>
                        {step.pctOfPrevious}% from previous
                        {step.dropFromPrevious > 0 ? ` (−${step.dropFromPrevious})` : ''}
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gd-sunken" aria-hidden>
                  <div
                    className={cn('h-full rounded-full', worst ? 'bg-gd-danger' : 'bg-gd-accent')}
                    style={{ width: `${Math.max(step.pctOfSignups, step.count > 0 ? 1 : 0)}%` }}
                  />
                </div>
              </div>
            );
          })}
          <p className="pt-1 text-[12px] text-gd-fg-subtle">
            Sources: auth users (signup date) · purchased_numbers (ever held one) · leads (not deleted, not sample) · calls
            (outbound; connected = answered or duration &gt; 0, not voicemail) · subscriptions (paying or past due now).
            {capped && ' Only the 500 most recent signups in the window are counted.'}
          </p>
        </div>
      )}
    </SectionCard>
  );
}
