/**
 * Public marketing prices — derived from the billing catalog.
 *
 * Never hardcode a GrowthDialer price in marketing copy, metadata, or
 * JSON-LD. Import from here so the site always matches what checkout charges.
 */
import { BILLING_CATALOG, type BillingPlan } from '@/lib/billing/catalog';

export const PLAN_ORDER: readonly BillingPlan[] = ['starter', 'growth', 'pro'];

/** Annual billing discount vs monthly, rounded (e.g. 20). */
export const ANNUAL_DISCOUNT_PCT = Math.round(
  (1 - BILLING_CATALOG.starter.annual / BILLING_CATALOG.starter.monthly) * 100,
);

export const TRIAL_DAYS = 7;

export function usd(amount: number): string {
  return `$${amount.toLocaleString('en-US')}`;
}

export type PlanPrice = {
  id: BillingPlan;
  name: string;
  description: string;
  monthly: number;
  annual: number;
  annualBilled: number;
};

export const PLAN_PRICES: readonly PlanPrice[] = PLAN_ORDER.map((id) => ({
  id,
  ...BILLING_CATALOG[id],
}));

/** "$49/seat/mo, or $39/seat/mo billed annually" */
export function planPriceLine(id: BillingPlan): string {
  const p = BILLING_CATALOG[id];
  return `${usd(p.monthly)}/seat/mo, or ${usd(p.annual)}/seat/mo billed annually`;
}

/** Lowest monthly and annual per-seat prices (Starter). */
export const STARTING_PRICE = {
  monthly: usd(BILLING_CATALOG.starter.monthly),
  annual: usd(BILLING_CATALOG.starter.annual),
} as const;

/** "Starter $49, Growth $79, Pro $119 per seat per month ($39, $63, $95 billed annually)" */
export const PRICING_SUMMARY = `${PLAN_PRICES.map((p) => `${p.name} ${usd(p.monthly)}`).join(', ')} per seat per month (${PLAN_PRICES.map((p) => usd(p.annual)).join(', ')} billed annually)`;

/** schema.org Offer list for JSON-LD — monthly and annual offers per plan. */
export function planOffersJsonLd(url = 'https://growthdialer.com/pricing') {
  return PLAN_PRICES.flatMap((p) => [
    {
      '@type': 'Offer',
      name: `${p.name} (monthly)`,
      url,
      price: String(p.monthly),
      priceCurrency: 'USD',
      availability: 'https://schema.org/InStock',
      priceSpecification: {
        '@type': 'UnitPriceSpecification',
        price: String(p.monthly),
        priceCurrency: 'USD',
        unitText: 'per seat per month',
        billingDuration: 'P1M',
      },
    },
    {
      '@type': 'Offer',
      name: `${p.name} (annual)`,
      url,
      price: String(p.annualBilled),
      priceCurrency: 'USD',
      availability: 'https://schema.org/InStock',
      priceSpecification: {
        '@type': 'UnitPriceSpecification',
        price: String(p.annualBilled),
        priceCurrency: 'USD',
        unitText: `per seat per year (${usd(p.annual)}/seat/mo)`,
        billingDuration: 'P1Y',
      },
    },
  ]);
}
