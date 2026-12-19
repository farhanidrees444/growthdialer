/**
 * Fallback plan prices (copy of the product's lib/billing/catalog.ts). At build
 * time scripts/sync-repo-data.mjs reads the live catalog from the repo and
 * lib/data/repo.ts prefers that, so a price change in the product flows in on
 * the next console build.
 */
export const BILLING_CATALOG = {
  starter: {
    name: "Starter",
    monthly: 49,
    annual: 39,
    annualBilled: 468,
    description: "A focused calling workspace for independent sales reps.",
  },
  growth: {
    name: "Growth",
    monthly: 79,
    annual: 63,
    annualBilled: 756,
    description: "Call intelligence and coaching for a growing sales floor.",
  },
  pro: {
    name: "Pro",
    monthly: 119,
    annual: 95,
    annualBilled: 1140,
    description: "Advanced visibility and controls for high-volume teams.",
  },
} as const;
export type BillingPlan = keyof typeof BILLING_CATALOG;
export type BillingCycle = "monthly" | "annual";

/** Same rule as the product: active or trialing with a paid-through date in the future. */
export function hasSubscriptionAccess(status: string, periodEnd: string | null, now = Date.now()): boolean {
  return ['active', 'trialing'].includes(status) && !!periodEnd && Date.parse(periodEnd) > now;
}

/** Accept real UTC instants, including Auth's microsecond precision. */
function utcInstant(value: string | null | undefined): number {
  const match = value?.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(?:Z|\+00:00)$/);
  if (!match) return NaN;
  const normalized = `${match[1]}.${(match[2] || '').padEnd(3, '0').slice(0, 3)}Z`;
  const instant = Date.parse(normalized);
  return Number.isFinite(instant) && new Date(instant).toISOString() === normalized ? instant : NaN;
}

/** Product rule: confirmed pre-rollout accounts keep access until they start a provider subscription. */
export function isGrandfatheredBillingAccess(
  createdAt: string | null | undefined,
  hasProviderSubscription: boolean,
  confirmedAt: string | null | undefined,
  cutoff: string | null | undefined,
): boolean {
  if (hasProviderSubscription || !Number.isFinite(utcInstant(confirmedAt))) return false;
  const created = utcInstant(createdAt);
  const before = utcInstant(cutoff);
  return Number.isFinite(created) && Number.isFinite(before) && created < before;
}
