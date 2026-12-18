/**
 * Server-only billing feature flag.
 *
 * Billing (checkout, portal, and webhooks) is bypassed unless
 * BILLING_ENABLED=true is set in the environment.
 *
 * Default: OFF. Never import this module from client components; read the
 * `billingEnabled` field of /api/subscription/status on the client instead.
 */
export function isBillingEnabled(): boolean {
  return process.env.BILLING_ENABLED === 'true';
}
