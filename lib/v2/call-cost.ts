/** What the voice service says a call leg cost. Pure reading of its report; no network. */
export interface LegCost { ref: string; controlId: string | null; sessionId: string | null; cost: number; currency: string; seconds: number | null; parts: Array<{ part: string; cost: number; rate: number | null }> }

const num = (v: unknown): number | null => { const n = typeof v === 'string' && v.trim() ? Number(v) : typeof v === 'number' ? v : NaN; return Number.isFinite(n) ? n : null; };
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

/** Null when the report is an error or carries no usable amount. */
export function readLegCost(payload: unknown): LegCost | null {
  const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
  if (p.status && p.status !== 'success') return null;
  const ref = str(p.call_leg_id) ?? str(p.call_control_id);
  if (!ref) return null;
  const raw = Array.isArray(p.cost_parts) ? (p.cost_parts as Array<Record<string, unknown>>) : [];
  const parts = raw.map((c) => ({ part: str(c.call_part) ?? 'other', cost: num(c.cost) ?? 0, rate: num(c.rate) }));
  const cost = num(p.total_cost) ?? (parts.length ? parts.reduce((s, c) => s + c.cost, 0) : null);
  if (cost === null || cost < 0) return null;
  const seconds = num(p.billed_duration_secs);
  return {
    ref, controlId: str(p.call_control_id), sessionId: str(p.call_session_id),
    cost: Math.round(cost * 1e6) / 1e6, currency: str(raw[0]?.currency) ?? 'USD',
    seconds: seconds === null ? null : Math.round(seconds), parts,
  };
}

/** What a user would pay with our margin on top, to the cent and never below the cost. */
export const MARGIN = 0.2;
export const withMargin = (cost: number): number => (cost > 0 ? Math.ceil(cost * (1 + MARGIN) * 100 - 1e-9) / 100 : 0);
