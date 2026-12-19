'use client';

import { useState } from 'react';
import { Check, Clock, HelpCircle, Loader2, RotateCcw, X } from 'lucide-react';
import { decideFinding } from '@/lib/data/agent-actions';
import { allowedActions, type FindingStatus } from '@/lib/logic/agents';
import { SNOOZE_OPTIONS } from '@/lib/logic/snooze';
import { Popover, localToIso, toast, useAction } from '@/components/kit';
import { btn, inputCls } from '@/components/ui';
import { cn } from '@/lib/cn';

const chip = cn(btn.base, btn.secondary, btn.sm);

/** Approve / Reject / Snooze (+ More info, Done, Reopen when allowed). Records the decision only. */
export function DecisionButtons({ id, status, preview = false, compact = false }: { id: string; status: FindingStatus; preview?: boolean; compact?: boolean }) {
  const { pending, run } = useAction();
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const allowed = new Set(allowedActions(status));
  const act = (action: string, msg: string, snooze?: { option: string; customAt?: string }) =>
    run(() => decideFinding(id, action, snooze), msg, () => setOpen(false));

  if (preview) {
    return <span className="text-[11.5px] text-subtle">Preview: run the migration to decide</span>;
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {pending && <Loader2 className="h-3.5 w-3.5 animate-spin text-subtle" aria-hidden />}
      {allowed.has('approve') && (
        <button type="button" disabled={pending} className={cn(btn.base, btn.sm, 'bg-ok text-white hover:bg-[#15803d]')} onClick={() => act('approve', 'Approved (draft only)')}>
          <Check className="h-3.5 w-3.5" aria-hidden /> Approve
        </button>
      )}
      {allowed.has('reject') && (
        <button type="button" disabled={pending} className={cn(chip, 'hover:text-bad')} onClick={() => act('reject', 'Rejected')}>
          <X className="h-3.5 w-3.5" aria-hidden /> Reject
        </button>
      )}
      {allowed.has('snooze') && (
        <Popover
          label="Snooze suggestion"
          open={open}
          onOpenChange={setOpen}
          triggerClassName={chip}
          trigger={
            <>
              <Clock className="h-3.5 w-3.5" aria-hidden /> Snooze
            </>
          }
        >
          <div className="w-72">
            <div className="grid grid-cols-4 gap-1">
              {SNOOZE_OPTIONS.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  title={o.label}
                  disabled={pending}
                  onClick={() => act('snooze', `Snoozed ${o.label}`, { option: o.key })}
                  className="h-7 rounded-sm border border-line font-mono text-[11.5px] text-muted hover:border-accent-line hover:bg-accent-soft hover:text-fg"
                >
                  {o.key}
                </button>
              ))}
            </div>
            <form
              className="mt-2 flex items-center gap-1.5 border-t border-line pt-2"
              onSubmit={(e) => {
                e.preventDefault();
                const iso = localToIso(custom);
                if (!iso) return toast.error('Pick a date and time.');
                act('snooze', 'Snoozed', { option: 'custom', customAt: iso });
              }}
            >
              <input type="datetime-local" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Custom snooze" className={cn(inputCls, 'h-7 px-2 text-[12px]')} />
              <button type="submit" className={chip} disabled={pending || !custom}>
                Set
              </button>
            </form>
          </div>
        </Popover>
      )}
      {!compact && allowed.has('info') && (
        <button type="button" disabled={pending} className={cn(btn.base, btn.ghost, btn.sm)} onClick={() => act('info', 'Asked for more info')}>
          <HelpCircle className="h-3.5 w-3.5" aria-hidden /> More info
        </button>
      )}
      {allowed.has('done') && status === 'approved' && (
        <button type="button" disabled={pending} className={chip} onClick={() => act('done', 'Marked done')}>
          <Check className="h-3.5 w-3.5" aria-hidden /> Mark done
        </button>
      )}
      {allowed.has('reopen') && status !== 'snoozed' && (
        <button type="button" disabled={pending} className={chip} onClick={() => act('reopen', 'Reopened')}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reopen
        </button>
      )}
    </div>
  );
}
