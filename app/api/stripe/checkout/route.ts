import { isWhopSelected } from '@/lib/billing/whop';
import { NextRequest } from "next/server";
import { stripe, isStripeConfigured, PLANS, type PlanKey } from "@/lib/stripe";
import { createClient } from "@/lib/supabase/server";
import { isBillingEnabled } from '@/lib/billing/billing-flag';
import { enforceRateLimit } from '@/lib/security/rate-limit';

function stripeReadyForPlan(planData: (typeof PLANS)[PlanKey]) {
  if (!isStripeConfigured()) return false;
  if (!planData.priceId?.trim()) return false;
  return true;
}

export async function POST(req: NextRequest) {
  // Legacy checkout: retired when the current billing provider is selected.
  if (isWhopSelected()) return Response.json({ error: 'Choose your subscription on the pricing page' }, { status: 410 });
  // Billing bypass: checkout/portal disabled until BILLING_ENABLED=true.
  if (!isBillingEnabled()) {
    return Response.json({ error: 'Billing is temporarily unavailable', billingEnabled: false }, { status: 410 });
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return Response.json({ error: 'Sign in to upgrade your plan' }, { status: 401 });
  }
  const rateLimited = await enforceRateLimit(req, 'billingCheckout', user.id);
  if (rateLimited) return rateLimited;
  const { plan, annual } = (await req.json()) as { plan: PlanKey; annual: boolean };

  if (!PLANS[plan]) {
    return Response.json({ error: "Invalid plan" }, { status: 400 });
  }

  const planData = PLANS[plan];

  // Enterprise — no checkout, redirect to contact
  if (!planData.priceId) {
    return Response.json({ url: "/contact-sales" });
  }

  if (!stripeReadyForPlan(planData)) {
    const signup = new URL("/signup", req.nextUrl.origin);
    signup.searchParams.set("plan", plan);
    if (annual) signup.searchParams.set("billing", "annual");
    return Response.json({ url: signup.toString() });
  }

  try {
    const checkoutSession = await stripe.checkout.sessions.create({
      mode: "subscription",
      payment_method_types: ["card"],
      line_items: [
        {
          price: planData.priceId,
          quantity: 1,
        },
      ],
      success_url: `${process.env.NEXT_PUBLIC_APP_URL}/dashboard?upgraded=true`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/pricing`,
      customer_email: user?.email ?? undefined,
      metadata: {
        plan,
        annual: annual ? "true" : "false",
        userId: user.id,
      },
      subscription_data: {
        trial_period_days: 14,
      },
    });

    return Response.json({ url: checkoutSession.url });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Billing error";
    return Response.json({ error: message }, { status: 500 });
  }
}
