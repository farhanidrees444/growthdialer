import { retiredBillingEndpoint } from '@/lib/billing/retired';

// Retired: previous billing system. Kept as a 410 for old clients.
export function POST() {
  return retiredBillingEndpoint();
}
