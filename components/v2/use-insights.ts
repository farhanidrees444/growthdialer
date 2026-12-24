'use client';

import { useCallback, useEffect, useState } from 'react';
import { pollWhileVisible } from '@/lib/v2/poll';
import type { Insights } from '@/lib/v2/insights';

export interface LatestCall {
  id: string; contact: string; company: string | null; number: string | null; direction: 'incoming' | 'outgoing'; result: string;
  disposition: string | null; seconds: number; at: string; message: boolean; recorded: boolean;
}
export interface InsightsData extends Insights { latest: LatestCall[]; desk: { calls: number; seconds: number }; capped?: boolean }

/** The numbers for Home and Reports, read again every minute. While a new period loads the old one stays, dimmed. */
export function useInsights(days: number, person = '') {
  const [data, setData] = useState<(InsightsData & { person: string }) | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const res = await fetch(`/api/v2/insights?days=${days}&tz=${encodeURIComponent(tz)}${person ? `&person=${person}` : ''}`, { credentials: 'same-origin', signal });
      if (!res.ok) throw new Error(String(res.status));
      setData({ ...((await res.json()) as InsightsData), person });
      setFailed(false);
    } catch { if (!signal?.aborted) setFailed(true); }
  }, [days, person]);
  useEffect(() => {
    const stop = new AbortController();
    queueMicrotask(() => void load(stop.signal));
    const rest = pollWhileVisible(() => void load(stop.signal), 60_000);
    return () => { stop.abort(); rest(); };
  }, [load]);
  return { data, failed, stale: data !== null && (data.days !== days || data.person !== person), reload: () => void load() };
}
