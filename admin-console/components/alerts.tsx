'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { BellOff, X } from 'lucide-react';
import { closeAlert, pruneAlertState, snoozeAlert, visibleAlerts, type AdminAlert, type AlertStateMap } from '@/lib/logic/metrics';
import { cn } from '@/lib/cn';

const KEY = 'gdc-alerts';

function read(): AlertStateMap {
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' ? (v as AlertStateMap) : {};
  } catch {
    return {};
  }
}

/** Derived alerts; each can be snoozed for a day or closed (kept in this browser only). */
export function AlertsList({ alerts }: { alerts: AdminAlert[] }) {
  const [view, setView] = useState<{ state: AlertStateMap; now: number } | null>(null);
  useEffect(() => {
    queueMicrotask(() => {
      const now = Date.now();
      setView({ state: pruneAlertState(alerts, read(), now), now });
    });
  }, [alerts]);
  const save = (next: AlertStateMap) => {
    setView((v) => ({ state: next, now: v?.now ?? 0 }));
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* storage blocked */
    }
  };
  if (view == null) return null;
  const { state, now } = view;
  const shown = visibleAlerts(alerts, state, now);
  if (shown.length === 0) return null;
  return (
    <ul className="space-y-2" aria-label="Alerts">
      {shown.map((a) => (
        <li
          key={a.key}
          className={cn(
            'flex items-start gap-3 rounded-lg border px-4 py-3',
            a.severity === 'danger' ? 'border-bad/30 bg-bad-soft' : a.severity === 'warn' ? 'border-warn/25 bg-warn-soft' : 'border-info/25 bg-info-soft',
          )}
        >
          <span
            aria-hidden
            className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', a.severity === 'danger' ? 'bg-bad' : a.severity === 'warn' ? 'bg-warn' : 'bg-info')}
          />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium text-fg">
              {a.href ? (
                <Link href={a.href} className="hover:underline">
                  {a.title}
                </Link>
              ) : (
                a.title
              )}
            </p>
            <p className="text-[12px] text-muted">{a.detail}</p>
          </div>
          <button
            type="button"
            onClick={() => save(snoozeAlert(state, a.key, now))}
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-muted hover:bg-hover hover:text-fg"
          >
            <BellOff className="h-3.5 w-3.5" aria-hidden /> 1 day
          </button>
          <button
            type="button"
            onClick={() => save(closeAlert(state, a.key))}
            className="grid h-7 w-7 place-items-center rounded-md text-subtle hover:bg-hover hover:text-fg"
            aria-label="Close alert"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}
