import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { membershipSchema, membershipState } from "./whop-membership";
import { whopSandbox } from "./whop";
import { captureServerEvent } from "@/lib/analytics/server";

interface SubscriptionSnapshot {
  user_id: string;
  plan: string | null;
  billing_cycle: string | null;
  seats: number | null;
  status: string | null;
  whop_membership_id: string | null;
  cancel_at_period_end: boolean | null;
}

async function readSubscription(
  db: SupabaseClient,
  userId: string | null,
): Promise<SubscriptionSnapshot | null> {
  if (!userId) return null;
  try {
    const { data } = await db
      .from("subscriptions")
      .select("user_id, plan, billing_cycle, seats, status, whop_membership_id, cancel_at_period_end")
      .eq("user_id", userId)
      .maybeSingle();
    return (data as SubscriptionSnapshot | null) ?? null;
  } catch {
    return null;
  }
}

const PAID = new Set(["active", "trialing"]);

/** Product analytics for billing transitions. Best effort; never throws. */
async function emitBillingAnalytics(
  before: SubscriptionSnapshot | null,
  after: SubscriptionSnapshot | null,
) {
  if (!after) return;
  const base = {
    plan: after.plan ?? "unknown",
    cycle: after.billing_cycle ?? "monthly",
    seats: Number(after.seats ?? 1),
    sandbox: whopSandbox(),
  };
  const person = {
    plan: base.plan,
    plan_status: after.status ?? "none",
    billing_cycle: base.cycle,
    seats: base.seats,
  };
  const sameMembership =
    !!before && before.whop_membership_id === after.whop_membership_id;

  const nowPaid = PAID.has(after.status ?? "");
  const wasPaid = sameMembership && PAID.has(before?.status ?? "");
  if (nowPaid && !wasPaid) {
    await captureServerEvent(
      "plan_started",
      after.user_id,
      { ...base, status: after.status ?? "active", source: "server" },
      person,
    );
  }

  const nowCancelling = after.status === "canceled" || after.cancel_at_period_end === true;
  const wasCancelling =
    sameMembership &&
    (before?.status === "canceled" || before?.cancel_at_period_end === true);
  if (sameMembership && nowCancelling && !wasCancelling) {
    await captureServerEvent(
      "plan_cancelled",
      after.user_id,
      { ...base, at_period_end: after.status !== "canceled", source: "server" },
      person,
    );
  }
}

/** Only call with an authenticated provider response, never browser payloads. */
export async function syncWhopMembership(
  db: SupabaseClient,
  value: unknown,
  eventId = `sync_${randomUUID()}`,
) {
  const membership = membershipSchema.parse(value);
  if (membership.account.id !== process.env.WHOP_COMPANY_ID)
    throw new Error("Account mismatch");
  const intent = z.uuid().parse(membership.metadata.growthdialer_intent);

  let billingUser: string | null = null;
  try {
    const { data } = await db
      .from("billing_checkout_intents")
      .select("user_id")
      .eq("id", intent)
      .maybeSingle();
    billingUser = (data?.user_id as string | undefined) ?? null;
  } catch {
    billingUser = null;
  }
  const before = await readSubscription(db, billingUser);

  const { error } = await db.rpc("apply_whop_membership", {
    p_event_id: eventId,
    p_intent_id: intent,
    p_membership_id: membership.id,
    p_plan_id: membership.plan_id,
    p_product_id: membership.product_id,
    p_status: membershipState(membership.status),
    p_updated_at: membership.updated_at,
    p_period_start: membership.current_period_start,
    p_period_end: membership.current_period_end,
    p_cancel_at_period_end: membership.cancel_at_period_end,
    p_sandbox: whopSandbox(),
  });
  if (error) throw error;

  try {
    await emitBillingAnalytics(before, await readSubscription(db, billingUser));
  } catch {
    /* analytics must never fail a billing sync */
  }
  return membership;
}
