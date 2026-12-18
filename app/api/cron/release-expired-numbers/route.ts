import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';
import { releaseTelephonyNumber } from '@/lib/telephony/telnyx/numbers';
import { isBillingEnabled } from '@/lib/billing/billing-flag';
import { extendBillingDate } from '@/lib/numbers/billing-lifecycle';
import { findUsersWithNumberCoverage } from '@/lib/numbers/subscription-coverage';

export const dynamic = 'force-dynamic';

/** Renew covered numbers this many days before their date, so they never lapse. */
const RENEW_AHEAD_MS = 3 * 24 * 60 * 60 * 1000;

type NumberRow = {
  id: string;
  user_id: string;
  phone_number: string;
  telnyx_number_id: string | null;
  next_billing_date: string | null;
};

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Billing bypass: never release real telephony numbers while billing is
  // disabled — there is no subscription state to expire against.
  if (!isBillingEnabled()) {
    return NextResponse.json({ released: 0, renewed: 0, skipped: 'billing-disabled' });
  }

  const supabase = createServiceClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Service client unavailable' }, { status: 500 });
  }

  const now = Date.now();
  const { data: due, error: fetchErr } = await supabase
    .from('purchased_numbers')
    .select('id, user_id, phone_number, telnyx_number_id, next_billing_date')
    .eq('status', 'active')
    .is('stripe_subscription_id', null)
    .lt('next_billing_date', new Date(now + RENEW_AHEAD_MS).toISOString());

  if (fetchErr) {
    console.error('[CRON-NUMBERS] Fetch error:', fetchErr);
    return NextResponse.json({ error: fetchErr.message }, { status: 500 });
  }

  const rows = (due ?? []) as NumberRow[];
  const covered = await findUsersWithNumberCoverage(
    supabase,
    rows.map((r) => r.user_id),
  );

  let released = 0;
  let renewed = 0;

  for (const number of rows) {
    // Paid or grandfathered account: the number is part of the plan — renew it.
    if (covered.has(number.user_id)) {
      const { error } = await supabase
        .from('purchased_numbers')
        .update({ next_billing_date: extendBillingDate(number.next_billing_date, now) })
        .eq('id', number.id);
      if (error) {
        console.error('[CRON-NUMBERS] Renew failed:', number.phone_number, error.message);
      } else {
        renewed++;
      }
      continue;
    }

    // Not covered and not yet past its date: leave it for a later run.
    const expiresAt = number.next_billing_date ? Date.parse(number.next_billing_date) : NaN;
    if (!Number.isFinite(expiresAt) || expiresAt >= now) continue;

    if (number.telnyx_number_id) {
      const providerReleased = await releaseTelephonyNumber(number.telnyx_number_id);
      if (!providerReleased) {
        console.error('[CRON-NUMBERS] Provider release failed:', number.phone_number);
        continue;
      }
    }

    await supabase
      .from('purchased_numbers')
      .update({ status: 'released', released_at: new Date().toISOString(), is_default: false })
      .eq('id', number.id);

    await supabase.from('notifications').insert({
      user_id: number.user_id,
      title: 'Number Released',
      message: `${number.phone_number} has been released because the account has no active subscription. Restart your plan and claim a new number to keep calling.`,
      type: 'warning',
      read: false,
    }).maybeSingle();

    released++;
    console.log('[CRON-NUMBERS] Released:', number.phone_number);
  }

  console.log('[CRON-NUMBERS] done', { renewed, released, checked: rows.length });
  return NextResponse.json({ released, renewed });
}
