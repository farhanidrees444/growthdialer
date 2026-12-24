import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';

/**
 * General API rate limiting (fixed window, Postgres-backed).
 *
 * Backed by `public.api_rate_limits` + `public.api_rate_limit_hit` RPC
 * (supabase/migrations/20261218120000_api_rate_limits.sql). If the service
 * client, table or RPC is unavailable the limiter FAILS OPEN and logs, so a
 * missing migration never takes the product down.
 */

export interface RateLimitRule {
  /** Max requests per window. */
  limit: number;
  /** Window length in seconds. */
  windowSeconds: number;
}

/** All limits in one place. Keys are bucket names used in Postgres keys. */
export const RATE_LIMITS = {
  /** Anonymous marketing forms (contact, integrations waitlist). Per IP / user. */
  publicForm: { limit: 5, windowSeconds: 60 },
  /** Invitation lookup / accept — slows token guessing. */
  invitation: { limit: 20, windowSeconds: 600 },
  /** Single outbound call placement. */
  callDial: { limit: 30, windowSeconds: 60 },
  /** Starting a parallel / power dialer session. */
  dialerSessionStart: { limit: 10, windowSeconds: 60 },
  /** Parallel dialer batch dials (each places several calls). */
  dialerBatch: { limit: 60, windowSeconds: 60 },
  /** Available number search. */
  numberSearch: { limit: 30, windowSeconds: 60 },
  /** Number purchase. */
  numberPurchase: { limit: 10, windowSeconds: 3600 },
  /** Outbound SMS send. */
  smsSend: { limit: 30, windowSeconds: 60 },
  /** Lead CSV import. */
  leadsImport: { limit: 10, windowSeconds: 600 },
  /** Lead bulk update/delete. */
  leadsBulk: { limit: 30, windowSeconds: 60 },
  /** Lead export. */
  leadsExport: { limit: 10, windowSeconds: 600 },
  /** Creating checkout sessions. */
  ownNumberCode: { limit: 5, windowSeconds: 86_400 },
  ownNumberPhone: { limit: 4, windowSeconds: 86_400 },
  ownNumberCheck: { limit: 8, windowSeconds: 600 },
  billingCheckout: { limit: 10, windowSeconds: 600 },
} as const satisfies Record<string, RateLimitRule>;

export type RateLimitBucket = keyof typeof RATE_LIMITS;

export const RATE_LIMIT_MESSAGE = 'Too many requests. Please wait a moment and try again.';

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

let lastFailOpenLog = 0;
function logFailOpen(reason: string) {
  // Avoid flooding logs when the migration has not been applied yet.
  const now = Date.now();
  if (now - lastFailOpenLog < 60_000) return;
  lastFailOpenLog = now;
  console.error(`[rate-limit] FAILING OPEN: ${reason}`);
}

/** Best-effort client IP from proxy headers. */
export function getClientIp(request: Request): string {
  const xff = request.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const real = request.headers.get('x-real-ip')?.trim();
  if (real) return real.slice(0, 64);
  return 'unknown';
}

export async function checkRateLimit(
  request: Request,
  bucket: RateLimitBucket,
  userId?: string | null,
): Promise<RateLimitResult> {
  const rule: RateLimitRule = RATE_LIMITS[bucket];
  const identity = userId ? `u:${userId}` : `ip:${getClientIp(request)}`;
  const key = `${bucket}:${identity}`;
  const open: RateLimitResult = { allowed: true, limit: rule.limit, remaining: rule.limit, retryAfterSeconds: 0 };

  const supabase = createServiceClient();
  if (!supabase) {
    logFailOpen('service client not configured');
    return open;
  }

  try {
    const { data, error } = await supabase.rpc('api_rate_limit_hit', {
      p_key: key,
      p_window_seconds: rule.windowSeconds,
    });
    if (error) {
      logFailOpen(`rpc error (${error.code ?? 'unknown'}): ${error.message}`);
      return open;
    }
    const row = (Array.isArray(data) ? data[0] : data) as { hits?: number; reset_at?: string } | null;
    if (!row || typeof row.hits !== 'number') {
      logFailOpen('rpc returned no row');
      return open;
    }
    const resetMs = row.reset_at ? new Date(row.reset_at).getTime() : Date.now() + rule.windowSeconds * 1000;
    const retryAfterSeconds = Math.max(1, Math.ceil((resetMs - Date.now()) / 1000));
    return {
      allowed: row.hits <= rule.limit,
      limit: rule.limit,
      remaining: Math.max(0, rule.limit - row.hits),
      retryAfterSeconds,
    };
  } catch (err) {
    logFailOpen(`exception: ${err instanceof Error ? err.message : String(err)}`);
    return open;
  }
}

export function rateLimitedResponse(result: RateLimitResult) {
  return NextResponse.json(
    { error: RATE_LIMIT_MESSAGE, code: 'RATE_LIMITED' },
    {
      status: 429,
      headers: {
        'Retry-After': String(result.retryAfterSeconds),
        'X-RateLimit-Limit': String(result.limit),
        'X-RateLimit-Remaining': '0',
      },
    },
  );
}

/**
 * Returns a 429 response when the caller is over the limit, otherwise null.
 * Pass the authenticated user id when available; anonymous callers are keyed by IP.
 */
export async function enforceRateLimit(
  request: Request,
  bucket: RateLimitBucket,
  userId?: string | null,
): Promise<NextResponse | null> {
  const result = await checkRateLimit(request, bucket, userId);
  return result.allowed ? null : rateLimitedResponse(result);
}
