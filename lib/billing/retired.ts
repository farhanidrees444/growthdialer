import { NextResponse } from 'next/server';

/**
 * Response for billing endpoints from the previous billing system. The routes
 * stay mounted so old clients and stale webhook subscriptions get a clear
 * "gone" answer instead of a 404. Subscriptions are bought on /pricing.
 */
export function retiredBillingEndpoint() {
  return NextResponse.json(
    { error: 'This billing endpoint has been retired. Choose your subscription on the pricing page.' },
    { status: 410 },
  );
}
