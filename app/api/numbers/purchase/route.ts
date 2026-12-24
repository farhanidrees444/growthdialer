import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isTelephonyConfigured } from '@/lib/telephony/telnyx/env';
import { purchaseTelephonyNumber, type PurchaseFailureReason } from '@/lib/telephony/telnyx/numbers';
import { resolveUserWorkspaceId } from '@/lib/inbound/resolve-workspace';
import { calculateRetailPrice } from '@/lib/pricing/calculate-price';
import { normalizeE164 } from '@/lib/inbound/phone';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { turnOnTexting } from '@/lib/v2/texting';
import { countryFacts } from '@/lib/v2/country-facts';
import { phoneInfo } from '@/lib/v2/phone-info';
import { planOf } from '@/lib/v2/plan-server';
import { trialStop } from '@/lib/v2/trial';
import { HOME_COUNTRIES } from '@/lib/v2/wallet';

export async function POST(request: NextRequest) {
  if (!isTelephonyConfigured()) {
    return NextResponse.json({ error: 'Voice service is not configured' }, { status: 503 });
  }

  try {
    const supabase = await createClient();
    const { data: { user: authUser } } = await supabase.auth.getUser();
    const userId = authUser?.id;
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const rateLimited = await enforceRateLimit(request, 'numberPurchase', userId);
    if (rateLimited) return rateLimited;

    const body = await request.json();
    const { phoneNumber, monthlyCost, country, numberType } = body as {
      phoneNumber: string;
      monthlyCost?: number;
      country?: string;
      numberType?: string;
    };

    // A plan holds a set number of phone numbers.
    const { limits, trial } = await planOf(supabase, userId);
    if (trial?.over) return NextResponse.json({ error: trialStop(trial).replace('to keep calling', 'to get a number'), code: 'PLAN_LIMIT' }, { status: 403 });
    if (trial && country && !HOME_COUNTRIES.includes(String(country).toUpperCase())) {
      return NextResponse.json({ error: 'On the free trial you can get a US or Canada number. Other countries open when you choose a plan.', code: 'PLAN_LIMIT' }, { status: 403 });
    }
    const { count: held } = await supabase.from('purchased_numbers').select('id', { count: 'exact', head: true }).eq('user_id', userId).neq('status', 'released');
    if ((held ?? 0) >= limits.numbers) {
      return NextResponse.json(
        { error: trial ? 'The free trial comes with one phone number. Choose a plan to add another.' : `Your plan holds ${limits.numbers} phone ${limits.numbers === 1 ? 'number' : 'numbers'}. Choose a bigger plan to add another.`, code: 'PLAN_LIMIT' },
        { status: 403 },
      );
    }

    const e164 = normalizeE164(phoneNumber);
    if (!e164) {
      return NextResponse.json({ error: 'Phone number is required' }, { status: 400 });
    }

    // Some countries ask for an address or documents before a number works. Those are not sold from here yet,
    // so nobody pays for a number that cannot be switched on.
    const numberCountry = phoneInfo(e164).country;
    const facts = numberCountry ? await countryFacts(numberCountry) : null;
    if (facts && facts.needs.length > 0) {
      return NextResponse.json(
        { error: 'Numbers in this country need documents first. Buying them here opens soon.', code: 'COUNTRY_NEEDS_DOCUMENTS' },
        { status: 409 },
      );
    }

    const failure: { reason: PurchaseFailureReason } = { reason: 'unknown' };
    const purchased = await purchaseTelephonyNumber({
      phoneNumber: e164,
      onFailure: (reason) => { failure.reason = reason; },
    });
    if (!purchased) {
      if (failure.reason === 'account_funds') {
        // Platform-side balance problem: alert ops, keep the user message generic.
        console.error('[NUMBERS-PURCHASE] OPS ALERT: voice provider balance too low to buy numbers');
        return NextResponse.json(
          { error: 'Number purchasing is temporarily unavailable. Please try again later or contact support.', code: 'PURCHASE_UNAVAILABLE' },
          { status: 503 },
        );
      }
      if (failure.reason === 'number_unavailable') {
        return NextResponse.json(
          { error: 'That number was just taken. Please pick another one.', code: 'NUMBER_UNAVAILABLE' },
          { status: 409 },
        );
      }
      return NextResponse.json({ error: 'Could not purchase number' }, { status: 500 });
    }
    if (!purchased.connectionAssigned) {
      // Part 9: never allow a number with no Connection to look "purchased" —
      // it has no inbound routing and no outbound permissions.
      console.error('[NUMBERS-PURCHASE] Connection assignment failed for', purchased.phoneNumber);
      return NextResponse.json({
        error: 'Number was purchased but voice routing could not be configured. Contact support before using this number.',
      }, { status: 502 });
    }

    // New numbers can text as well as call. If this fails the number still works for calls,
    // and texting is turned on again with the first text sent from it.
    await turnOnTexting(purchased.providerId ?? null);

    const workspaceId = await resolveUserWorkspaceId(supabase, userId);

    const { count: existingCount } = await supabase
      .from('purchased_numbers')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .neq('status', 'released');

    const isDefault = !existingCount || existingCount === 0;
    const purchasedAt = new Date().toISOString();
    const nextBillingDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    // Price is always decided on the server; a client-sent monthlyCost is ignored.
    void monthlyCost;
    // The country's real price when we know it; the US prices otherwise.
    const retailCost = numberType !== 'toll_free' && facts?.monthly ? facts.monthly : calculateRetailPrice(numberType === 'toll_free' ? 2.0 : 1.0);

    const { error: insertError } = await supabase.from('purchased_numbers').insert({
      user_id: userId,
      workspace_id: workspaceId,
      phone_number: purchased.phoneNumber,
      telnyx_number_id: purchased.providerId,
      country: country ?? 'US',
      number_type: numberType ?? 'local',
      monthly_cost: retailCost,
      is_default: isDefault,
      status: 'active',
      billing_status: 'active',
      auto_renew: true,
      purchased_at: purchasedAt,
      next_billing_date: nextBillingDate,
    });

    if (insertError) {
      console.error('[NUMBERS-PURCHASE] DB insert failed:', insertError);
      return NextResponse.json({
        success: true,
        phoneNumber: purchased.phoneNumber,
        isDefault,
        warning: 'Number purchased but may not show immediately. Try Sync numbers.',
      });
    }

    if (isDefault) {
      await supabase
        .from('profiles')
        .update({ default_number: purchased.phoneNumber })
        .eq('user_id', userId);
    }

    return NextResponse.json({ success: true, phoneNumber: purchased.phoneNumber, isDefault });
  } catch (error) {
    console.error('[NUMBERS-PURCHASE]', error);
    return NextResponse.json({ error: 'Could not purchase number' }, { status: 500 });
  }
}
