/**
 * Client helper: ask the server-side compliance guard (DNC + calling hours)
 * whether a number may be dialed BEFORE the browser places the call.
 *
 * Returns the user-facing block message, or null when the dial may proceed.
 * Network/other errors return null — `/api/calls/dial` re-runs the guard on
 * registration and hangs up a blocked leg, so this is fail-open by design.
 */
export async function preflightDial(
  fetcher: (input: string, init?: RequestInit) => Promise<Response>,
  e164: string,
  leadId?: string | null,
): Promise<string | null> {
  try {
    const res = await fetcher('/api/calls/dial', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: e164, lead_id: leadId ?? undefined, preflight: true }),
    });
    if (res.status !== 403) return null;
    const data = (await res.json().catch(() => ({}))) as { code?: string; error?: string };
    return data.code === 'DIAL_BLOCKED' ? (data.error ?? 'This call is not allowed right now') : null;
  } catch {
    return null;
  }
}
