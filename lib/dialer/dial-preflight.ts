/**
 * Client helper: ask the server-side dial guard (DNC + calling hours +
 * caller-ID daily cap) whether a number may be dialed BEFORE the browser
 * places the call, and which caller ID to use.
 *
 * Network/other errors fail open (`blocked: null`, no caller ID) —
 * `/api/calls/dial` re-runs the guard on registration and hangs up a
 * blocked leg.
 */
export interface PreflightResult {
  /** User-facing block message, or null when the dial may proceed. */
  blocked: string | null;
  /** Machine reason for a block (e.g. `caller_id_cap`). */
  reason: string | null;
  /** Server-selected caller ID (local presence + rotation), when available. */
  fromNumber: string | null;
}

export const CALLER_ID_CAP_BLOCK_REASON = 'caller_id_cap';

export async function preflightDial(
  fetcher: (input: string, init?: RequestInit) => Promise<Response>,
  e164: string,
  leadId?: string | null,
): Promise<PreflightResult> {
  const open: PreflightResult = { blocked: null, reason: null, fromNumber: null };
  try {
    const res = await fetcher('/api/calls/dial', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: e164, lead_id: leadId ?? undefined, preflight: true }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      code?: string;
      error?: string;
      reason?: string;
      from_number?: string | null;
    };
    if (res.ok) {
      return { ...open, fromNumber: data.from_number || null };
    }
    if ((res.status === 403 || res.status === 429) && data.code === 'DIAL_BLOCKED') {
      return {
        blocked: data.error ?? 'This call is not allowed right now',
        reason: data.reason ?? null,
        fromNumber: null,
      };
    }
    return open;
  } catch {
    return open;
  }
}
