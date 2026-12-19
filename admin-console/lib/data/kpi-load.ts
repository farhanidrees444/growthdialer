/** Server-only: 30-day daily series for the KPIs and marketing sections. */
import 'server-only';
import { cache } from 'react';
import { serviceDb } from '@/lib/data/supabase';
import { memo, soft } from '@/lib/data/soft';
import { getAllUsers, getSubscriptions } from '@/lib/data/load';
import { dailyCounts } from '@/lib/logic/kpis';

const MAX_CALL_ROWS = 50_000;
const DAY_MS = 86_400_000;

export interface DailySeries {
  days: number;
  calls: number[] | null;
  outbound: number[] | null;
  connected: number[] | null;
  callsCapped: boolean;
  signups: number[] | null;
  newPaid: number[] | null;
}

interface CallRow {
  created_at: string;
  direction: string | null;
  status: string | null;
  answered_at: string | null;
  duration_seconds: number | null;
}

/** Same definition as the founder dashboard: outbound, not voicemail, answered or with talk time. */
function isConnected(c: CallRow): boolean {
  return c.direction === 'outbound' && c.status !== 'voicemail' && (Boolean(c.answered_at) || Number(c.duration_seconds ?? 0) > 0);
}

export const loadDailySeries = cache((days = 30): Promise<DailySeries> => memo(`series:${days}`, 60_000, () => readDailySeries(days), (s) => s.calls != null && s.signups != null));

async function readDailySeries(days: number): Promise<DailySeries> {
  const now = Date.now();
  const db = serviceDb();
  const since = new Date(now - days * DAY_MS).toISOString();

  const [callsRes, users, subs] = await Promise.all([
    db
      ? soft(
          db
            .from('calls')
            .select('created_at, direction, status, answered_at, duration_seconds')
            .gte('created_at', since)
            .order('created_at', { ascending: false })
            .limit(MAX_CALL_ROWS)
            .abortSignal(AbortSignal.timeout(12_000)),
          13_000,
        )
      : Promise.resolve(null),
    getAllUsers(),
    getSubscriptions(),
  ]);

  let calls: number[] | null = null;
  let outbound: number[] | null = null;
  let connected: number[] | null = null;
  let callsCapped = false;
  if (callsRes && !callsRes.error) {
    const rows = (callsRes.data ?? []) as CallRow[];
    callsCapped = rows.length >= MAX_CALL_ROWS;
    calls = dailyCounts(rows.map((r) => r.created_at), days, now);
    outbound = dailyCounts(rows.filter((r) => r.direction === 'outbound').map((r) => r.created_at), days, now);
    connected = dailyCounts(rows.filter(isConnected).map((r) => r.created_at), days, now);
  }

  return {
    days,
    calls,
    outbound,
    connected,
    callsCapped,
    signups: users ? dailyCounts(users.users.map((u) => u.created_at), days, now) : null,
    // A paying subscription row's created_at is when it started.
    newPaid: subs
      ? dailyCounts(
          subs.filter((s) => s.plan && s.plan !== 'trial' && s.status !== 'trialing').map((s) => s.created_at ?? null),
          days,
          now,
        )
      : null,
  };
}
