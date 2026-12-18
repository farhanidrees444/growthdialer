'use client';

import { useState } from 'react';
import { AlertTriangle, CalendarClock, Loader2, RefreshCw } from 'lucide-react';
import { useBillingCountdown } from '@/hooks/use-billing-countdown';
import type { NumberBillingFields } from '@/lib/numbers/billing-lifecycle';
import { cn } from '@/lib/utils';

export function NumberBillingBadge({
  num,
  onExtend,
  compact = false,
}: {
  num: NumberBillingFields & { id?: string };
  onExtend?: () => Promise<void>;
  compact?: boolean;
}) {
  const billing = useBillingCountdown(num);
  const [extending, setExtending] = useState(false);

  async function handleExtend() {
    if (!onExtend) return;
    setExtending(true);
    try {
      await onExtend();
    } finally {
      setExtending(false);
    }
  }

  if (billing.subscribed) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md border border-gd-success/30 bg-gd-success-soft px-2 py-0.5 text-[10px] font-semibold text-gd-success">
        Subscription active
      </span>
    );
  }

  if (!num.next_billing_date) return null;

  return (
    <div className={cn('flex flex-wrap items-center gap-2', compact && 'gap-1.5')}>
      <span
        className={cn(
          'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold tabular-nums',
          billing.expired
            ? 'border-gd-danger/30 bg-gd-danger-soft text-gd-danger'
            : billing.expiringSoon
              ? 'border-gd-warn/30 bg-gd-warn-soft text-gd-warn'
              : 'border-gd-accent-line bg-gd-accent-soft text-gd-accent-text',
        )}
      >
        {billing.expired ? (
          <AlertTriangle className="h-3 w-3 shrink-0" />
        ) : (
          <CalendarClock className="h-3 w-3 shrink-0 opacity-80" />
        )}
        {billing.label}
      </span>
      {onExtend && (billing.expired || billing.expiringSoon) && (
        <button
          type="button"
          disabled={extending}
          onClick={() => void handleExtend()}
          className="inline-flex items-center gap-1 rounded-md border border-gd-accent-line bg-gd-accent-soft px-2 py-0.5 text-[10px] font-semibold text-gd-accent-text transition hover:bg-gd-accent-soft disabled:opacity-50"
        >
          {extending ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
          Extend 30 days
        </button>
      )}
    </div>
  );
}
