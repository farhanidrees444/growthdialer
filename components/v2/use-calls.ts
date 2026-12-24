'use client';

import { useCallback, useEffect, useState } from 'react';

export interface CallItem {
  id: string;
  /** The colleague whose call this is. Not there on your own calls. */
  by?: string;
  contact: string;
  company: string | null;
  number: string | null;
  /** Our own number on this call. */
  line?: string | null;
  /** The list the lead is in. */
  list?: string | null;
  direction: 'incoming' | 'outgoing';
  result: 'connected' | 'missed' | 'voicemail' | 'no_answer';
  disposition: string | null;
  seconds: number;
  at: string;
  hasRecording: boolean;
  summary: string | null;
  transcript: string | null;
  notes: string | null;
  handled?: boolean;
}

/** Calls for the Calls page and Inbox, refreshed every 30 seconds. */
export function useCalls(days = 14, person = '') {
  const [calls, setCalls] = useState<CallItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [capped, setCapped] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/v2/calls?days=${days}${person ? `&person=${person}` : ''}`, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { calls: CallItem[]; capped?: boolean };
      setCalls(data.calls);
      setCapped(data.capped === true);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [days, person]);

  useEffect(() => {
    queueMicrotask(() => void load());
    const timer = window.setInterval(() => void load(), 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  return { calls, failed, capped, reload: load };
}
