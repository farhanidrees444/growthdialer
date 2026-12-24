/**
 * A browser places its own calls, so the number it calls from and whether it asked first cannot be trusted.
 * The server writes a short permit when it allows a call (number, plan, calling hours, do-not-call), and the
 * voice service's own report of the call must match one. A call without a permit is ended.
 * Kept in the table of expiring keys that only the server can reach.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

const MINUTES = 5;
const E164 = /^\+[1-9]\d{6,14}$/;
const prefix = (from: string, to: string) => `permit:${from}:${to}:`;

export async function writePermit(service: SupabaseClient, p: { userId: string; from: string; to: string }, now = Date.now()): Promise<boolean> {
  const row = { bucket_key: prefix(p.from, p.to) + p.userId, window_start: new Date(now).toISOString(), hits: 1, expires_at: new Date(now + MINUTES * 60_000).toISOString() };
  for (let i = 0; i < 2; i += 1) {
    const { error } = await service.from('api_rate_limits').upsert(row, { onConflict: 'bucket_key,window_start' });
    if (!error) return true;
    console.error('[permit] not written:', error.message);
  }
  return false;
}

/** Who was allowed to make this call. `unknown` when we could not look: then the call is left alone. */
export async function readPermit(service: SupabaseClient, from: string | null, to: string | null, now = Date.now()): Promise<{ userId: string | null; unknown: boolean }> {
  if (!from || !to || !E164.test(from) || !E164.test(to)) return { userId: null, unknown: false };
  const start = prefix(from, to);
  const { data, error } = await service.from('api_rate_limits').select('bucket_key')
    .like('bucket_key', `${start}%`).gte('expires_at', new Date(now).toISOString()).order('window_start', { ascending: false }).limit(1).maybeSingle();
  if (error) { console.error('[permit] not read:', error.message); return { userId: null, unknown: true }; }
  return { userId: data ? (data.bucket_key as string).slice(start.length) : null, unknown: false };
}

/** A call a browser placed itself: outgoing, not through our own calling app, and without the mark our server puts on its calls. */
export function placedByBrowser(payload: { direction?: string; connection_id?: string; client_state?: string | null }, appId: string | null): boolean {
  const out = /^(outgoing|outbound)$/i.test(payload.direction ?? '');
  return Boolean(out && appId && payload.connection_id && payload.connection_id !== appId && !payload.client_state);
}
