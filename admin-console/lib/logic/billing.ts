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
