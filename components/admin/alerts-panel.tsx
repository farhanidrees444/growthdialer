'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, BellOff, CheckCircle2, Clock, X } from 'lucide-react';
import { SectionCard } from '@/components/ui/section-card';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  closeAlert,
  pruneAlertState,
  snoozeAlert,
  visibleAlerts,
  type AdminAlert,
  type AlertStateMap,
} from '@/lib/admin/metrics';

const STORAGE_KEY = 'gd-admin-alerts';

function readState(): AlertStateMap {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : {};
    return parsed && typeof parsed === 'object' ? (parsed as AlertStateMap) : {};
  } catch {
    return {};
  }
}

function writeState(state: AlertStateMap) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable: snooze lasts for this view only */
  }
}

const SEVERITY_TONE = { danger: 'danger', warn: 'warn', info: 'info' } as const;
const SEVERITY_LABEL = { danger: 'Urgent', warn: 'Watch', info: 'FYI' } as const;

/** Alerts derived on the server; snooze (24h) and close are kept in this browser only. */
export function AlertsPanel({ alerts }: { alerts: AdminAlert[] }) {
  const [state, setState] = useState<AlertStateMap | null>(null);
  // Clock captured when storage is read or changed, so render stays pure.
  const [now, setNow] = useState(0);

  useEffect(() => {
    queueMicrotask(() => {
      const t = Date.now();
      const pruned = pruneAlertState(alerts, readState(), t);
      writeState(pruned);
      setNow(t);
      setState(pruned);
    });
  }, [alerts]);

  const update = useCallback((fn: (s: AlertStateMap, t: number) => AlertStateMap) => {
    const t = Date.now();
    setNow(t);
    setState((prev) => {
      const next = fn(prev ?? {}, t);
      writeState(next);
      return next;
    });
  }, []);

  // Before storage is read, show everything (server render matches first client render).
  const shown = state ? visibleAlerts(alerts, state, now) : alerts;
  const hidden = alerts.length - shown.length;

  return (
    <SectionCard
      id="alerts"
      title="Alerts"
      icon={AlertTriangle}
      description="Derived on each load. Snooze hides an alert for 24 hours; close hides it until it changes."
      actions={
        hidden > 0 ? (
          <button
            type="button"
            onClick={() => update(() => ({}))}
            className="inline-flex h-7 items-center gap-1.5 rounded-gd-md border border-gd-line px-2.5 text-xs font-medium text-gd-fg-muted outline-none transition-colors hover:bg-gd-hover hover:text-gd-fg focus-visible:shadow-[var(--gd-ring)]"
          >
            <BellOff className="h-3.5 w-3.5" aria-hidden />
            Show {hidden} hidden
          </button>
        ) : null
      }
      flush
    >
      {shown.length === 0 ? (
        <div className="flex items-center gap-2.5 px-4 py-5 text-[13px] text-gd-fg-muted">
          <CheckCircle2 className="h-4 w-4 text-gd-success" aria-hidden />
          {alerts.length === 0 ? 'Nothing needs attention.' : 'All alerts are snoozed or closed.'}
        </div>
      ) : (
        <ul className="divide-y divide-gd-line">
          {shown.map((alert) => (
            <li key={alert.key} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <StatusBadge tone={SEVERITY_TONE[alert.severity]} className="mt-0.5">
                  {SEVERITY_LABEL[alert.severity]}
                </StatusBadge>
                <div className="min-w-0">
                  <p className="text-[13.5px] font-medium text-gd-fg">
                    {alert.href ? (
                      <a href={alert.href} className="hover:underline">
                        {alert.title}
                      </a>
                    ) : (
                      alert.title
                    )}
                  </p>
                  <p className="mt-0.5 text-[12.5px] text-gd-fg-subtle">{alert.detail}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 pl-[68px] sm:pl-0">
                <button
                  type="button"
                  onClick={() => update((s, t) => snoozeAlert(s, alert.key, t))}
                  className="inline-flex h-7 items-center gap-1.5 rounded-gd-md border border-gd-line px-2.5 text-xs font-medium text-gd-fg-muted outline-none transition-colors hover:bg-gd-hover hover:text-gd-fg focus-visible:shadow-[var(--gd-ring)]"
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden />
                  Snooze 24h
                </button>
                <button
                  type="button"
                  onClick={() => update((s) => closeAlert(s, alert.key))}
                  aria-label={`Close alert: ${alert.title}`}
                  className="inline-flex h-7 items-center gap-1.5 rounded-gd-md border border-gd-line px-2.5 text-xs font-medium text-gd-fg-muted outline-none transition-colors hover:bg-gd-hover hover:text-gd-fg focus-visible:shadow-[var(--gd-ring)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                  Close
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
