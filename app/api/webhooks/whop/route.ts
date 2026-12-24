import { unwrapWebhook } from "@whop/sdk/helpers";
import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { getWhop, whopWebhookReady } from "@/lib/billing/whop";
import { syncWhopMembership } from "@/lib/billing/sync-membership";
import { createServiceClient } from "@/lib/supabase/service";
import { creditTopUp, isTopUpMeta, readTopUp, topUpProduct } from "@/lib/billing/top-up";
export const runtime = "nodejs";
const envelope = z.object({
  id: z.string(),
  type: z.string(),
  account_id: z.string(),
  data: z.object({ id: z.string() }).passthrough(),
});
export async function POST(request: NextRequest) {
  // Fail retryably while disabled: never silently discard a paid event.
  if (!whopWebhookReady() || !process.env.WHOP_WEBHOOK_SECRET)
    return NextResponse.json(
      { error: "Billing is unavailable" },
      { status: 503 },
    );
  let event;
  try {
    event = envelope.parse(
      unwrapWebhook(await request.text(), {
        headers: Object.fromEntries(request.headers),
        key: process.env.WHOP_WEBHOOK_SECRET,
      }),
    );
  } catch {
    return NextResponse.json({ error: "Invalid webhook" }, { status: 401 });
  }
  if (
    event.account_id !== process.env.WHOP_COMPANY_ID ||
    event.id !== request.headers.get("webhook-id")
  )
    return NextResponse.json(
      { error: "Invalid account or event" },
      { status: 400 },
    );
  // Payments never grant plan access: membership state is authoritative for that, including
  // failed renewals, expiration, refunds and end-of-period cancellation.
  // The one thing a payment does is add money to the calling balance, when it is a paid top-up.
  if (event.type === "payment.succeeded") {
    const wallet = createServiceClient();
    if (!wallet)
      return NextResponse.json({ error: "Billing persistence unavailable" }, { status: 503 });
    try {
      const paid = readTopUp(
        await getWhop().payments.retrieve({ id: event.data.id }),
        process.env.WHOP_COMPANY_ID,
        topUpProduct(),
      );
      if (!paid) return NextResponse.json({ received: true, ignored: true });
      await creditTopUp(wallet, paid);
      return NextResponse.json({ received: true });
    } catch {
      console.error("[WHOP-WEBHOOK] Top-up not credited");
      return NextResponse.json({ error: "Could not add funds" }, { status: 500 });
    }
  }
  if (!event.type.startsWith("membership."))
    return NextResponse.json({ received: true, ignored: true });
  const db = createServiceClient();
  if (!db)
    return NextResponse.json(
      { error: "Billing persistence unavailable" },
      { status: 503 },
    );
  try {
    const membership = await getWhop().memberships.retrieve({ id: event.data.id });
    // A top-up is one payment, not a plan: its membership changes nothing.
    if (isTopUpMeta((membership as { metadata?: unknown }).metadata))
      return NextResponse.json({ received: true, ignored: true });
    await syncWhopMembership(db, membership, event.id);
    return NextResponse.json({ received: true });
  } catch {
    console.error("[WHOP-WEBHOOK] Membership sync failed");
    return NextResponse.json(
      { error: "Could not sync subscription" },
      { status: 500 },
    );
  }
}
