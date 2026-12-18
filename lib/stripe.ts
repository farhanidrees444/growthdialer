import Stripe from "stripe";
import { BILLING_CATALOG } from "@/lib/billing/catalog";

// We do NOT instantiate at module load with a placeholder key — that hides
// missing-key bugs in production and makes every Stripe call return 401
// with no clear cause. Instead, export a lazy getter that throws a clear
// error when callers actually try to use Stripe without a real key.
const STRIPE_API_VERSION = "2026-05-27.dahlia";

let _stripe: Stripe | null = null;
function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key || key.includes("placeholder")) {
    throw new Error(
      "STRIPE_SECRET_KEY is not configured. Set it in Vercel → Settings → Environment Variables.",
    );
  }
  if (!_stripe) {
    _stripe = new Stripe(key, { apiVersion: STRIPE_API_VERSION, typescript: true });
  }
  return _stripe;
}

// Proxy keeps the old `stripe.<method>(...)` call style working everywhere
// without changing every consumer. The getter throws only when used.
export const stripe = new Proxy({} as Stripe, {
  get(_target, prop) {
    const real = getStripe() as unknown as Record<string | symbol, unknown>;
    const value = real[prop as string];
    return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(real) : value;
  },
});

export function isStripeConfigured(): boolean {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  return !!key && !key.includes("placeholder");
}

/**
 * Legacy Stripe checkout plans (/api/stripe/checkout). Prices and names come
 * from the billing catalog so nothing here can drift from what the site and
 * checkout show. Only `priceId` is read by the checkout route.
 */
export const PLANS = {
  starter: {
    name: BILLING_CATALOG.starter.name,
    priceId: process.env.STRIPE_STARTER_PRICE_ID ?? "",
    monthlyPrice: BILLING_CATALOG.starter.monthly,
    annualPrice: BILLING_CATALOG.starter.annual,
    description: BILLING_CATALOG.starter.description,
  },
  growth: {
    name: BILLING_CATALOG.growth.name,
    priceId: process.env.STRIPE_GROWTH_PRICE_ID ?? "",
    monthlyPrice: BILLING_CATALOG.growth.monthly,
    annualPrice: BILLING_CATALOG.growth.annual,
    description: BILLING_CATALOG.growth.description,
    popular: true,
  },
  enterprise: {
    name: "Enterprise",
    priceId: process.env.STRIPE_ENTERPRISE_PRICE_ID ?? "",
    monthlyPrice: null,
    annualPrice: null,
    description: "For large teams needing custom limits",
  },
} as const;

export type PlanKey = keyof typeof PLANS;
