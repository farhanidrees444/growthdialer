/** Adding money to the calling balance: one payment, credited once. Internal only. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { whopReady } from './whop';

export const TOP_UP_AMOUNTS = [10, 25, 50, 100];
export const topUpProduct = () => { const id = process.env.WHOP_PRODUCT_CREDIT?.trim(); return id?.startsWith('prod_') ? id : null; };
export const topUpReady = () => whopReady() && topUpProduct() !== null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PaidTopUp { ownerId: string; amount: number; paymentId: string }
/**
 * Pure: reads a payment the provider confirmed to our own key. Returns null for anything that is not a paid top-up
 * at exactly the price we asked, so a discount, another product or a half-paid charge never adds balance.
 */
export function readTopUp(payment: unknown, accountId: string | undefined, productId: string | null): PaidTopUp | null {
  const p = (payment && typeof payment === 'object' ? payment : {}) as Record<string, unknown>;
  const meta = (p.metadata && typeof p.metadata === 'object' ? p.metadata : {}) as Record<string, unknown>;
  const ownerId = typeof meta.growthdialer_top_up === 'string' ? meta.growthdialer_top_up : '';
  const amount = Number(meta.growthdialer_amount);
  if (!UUID.test(ownerId) || !TOP_UP_AMOUNTS.includes(amount)) return null;
  if (typeof p.id !== 'string' || !accountId || p.account_id !== accountId || !productId || p.product_id !== productId) return null;
  if (p.status !== 'paid' || p.refunded_at) return null;
  // The price before tax. The provider writes money either in whole units or in its smallest unit.
  const money = (p.subtotal ?? p.total) as { amount?: unknown; decimals?: unknown; currency?: unknown } | null;
  if (!money || String(money.currency ?? '').toLowerCase() !== 'usd') return null;
  const raw = Number(money.amount), decimals = Number(money.decimals ?? 2);
  const same = (a: number) => Math.abs(a - amount) < 0.005;
  if (!Number.isFinite(raw) || !(same(raw) || same(raw / 10 ** decimals))) return null;
  return { ownerId, amount, paymentId: p.id };
}

export const isTopUpMeta = (metadata: unknown): boolean => Boolean(metadata && typeof metadata === 'object' && 'growthdialer_top_up' in (metadata as object));

/** Adds the money once: the payment's id is the entry's reference. */
export async function creditTopUp(db: SupabaseClient, paid: PaidTopUp): Promise<void> {
  const { error } = await db.rpc('wallet_apply', { p_owner: paid.ownerId, p_user: paid.ownerId, p_kind: 'top_up', p_amount: paid.amount, p_ref: `pay:${paid.paymentId}`, p_call: null, p_note: null });
  if (error) throw new Error(error.message);
}
