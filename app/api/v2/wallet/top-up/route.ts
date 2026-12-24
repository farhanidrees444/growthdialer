import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { billingAppUrl, getWhop } from '@/lib/billing/whop';
import { TOP_UP_AMOUNTS, topUpProduct, topUpReady } from '@/lib/billing/top-up';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { teamOf } from '@/lib/v2/team-of';

/** Starts one payment that adds money to the calling balance. The balance changes only when the payment is confirmed. */
export async function POST(request: NextRequest) {
  const product = topUpProduct();
  if (!topUpReady() || !product) return NextResponse.json({ error: 'Adding funds is not available yet.' }, { status: 503 });
  const origin = billingAppUrl(request.headers.get('origin') || undefined);
  if (request.headers.get('origin') !== origin) return NextResponse.json({ error: 'Invalid request origin' }, { status: 403 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Please sign in to continue' }, { status: 401 });
  const limited = await enforceRateLimit(request, 'billingCheckout', user.id);
  if (limited) return limited;
  const team = await teamOf(supabase, user.id);
  if (team.role !== 'owner') return NextResponse.json({ error: 'Only the account owner can add funds.' }, { status: 403 });
  const amount = Number(((await request.json().catch(() => ({}))) as { amount?: unknown }).amount);
  if (!TOP_UP_AMOUNTS.includes(amount)) return NextResponse.json({ error: 'Choose an amount.' }, { status: 400 });

  try {
    const config = await getWhop().checkoutConfigurations.create({
      account_id: process.env.WHOP_COMPANY_ID!,
      mode: 'payment',
      plan: {
        account_id: process.env.WHOP_COMPANY_ID!,
        product_id: product,
        title: `Calling balance $${amount}`,
        plan_type: 'one_time',
        force_create_new_plan: true,
        currency: 'usd',
        initial_price: amount,
        visibility: 'hidden',
        release_method: 'buy_now',
      },
      metadata: { growthdialer_top_up: user.id, growthdialer_amount: String(amount) },
    }, { idempotencyKey: randomUUID() });
    // Always charged in US dollars: the balance is in dollars, and a local-currency price would not match it.
    if (!config.plan?.id) throw new Error('no plan');
    if (config.plan.adaptive_pricing_enabled !== false) await getWhop().plans.update({ id: config.plan.id, adaptive_pricing_enabled: false });
    return NextResponse.json({ sessionId: config.id, amount });
  } catch (err) {
    console.error('[top-up] could not start:', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'Could not start the payment. Please try again.' }, { status: 502 });
  }
}
