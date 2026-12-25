"use client";

import { useEffect, useRef, useState } from "react";
import { useSupabaseSession } from "@/lib/supabase/hooks";
import { useWorkspace } from "@/contexts/workspace-context";
import {
  analyticsEnabled,
  identifyUser,
  resetAnalytics,
  setPlanTraits,
  signupAlreadyTracked,
  trackSignup,
} from "@/lib/analytics/client";
import { onConsentChange } from "@/lib/analytics/consent";

/** OAuth sign-ups never pass through the signup form, so detect them here. */
const OAUTH_SIGNUP_WINDOW_MS = 15 * 60 * 1000;

export function PostHogIdentify() {
  const session = useSupabaseSession();
  const { currentRole } = useWorkspace();
  const user = session?.user;
  const userId = user?.id;
  const createdAt = user?.created_at;
  const provider = (user?.app_metadata?.provider as string | undefined) ?? "email";
  const prevUserId = useRef<string | undefined>(undefined);
  /** Kept in memory too, for browsers that block storage. */
  const signupSentFor = useRef<string | undefined>(undefined);
  // Re-run identify when the visitor accepts the cookie banner mid-session.
  const [consentVersion, setConsentVersion] = useState(0);
  useEffect(() => onConsentChange(() => setConsentVersion((v) => v + 1)), []);

  useEffect(() => {
    if (!analyticsEnabled()) return;

    if (!userId) {
      // Only reset after an actual sign-out, never on the initial empty session
      // (that would discard anonymous first-touch attribution).
      if (prevUserId.current) resetAnalytics();
      prevUserId.current = undefined;
      return;
    }
    prevUserId.current = userId;

    identifyUser({ userId, signupAt: createdAt, role: currentRole, authMethod: provider });

    const createdMs = createdAt ? new Date(createdAt).getTime() : NaN;
    if (
      provider !== "email" &&
      Number.isFinite(createdMs) &&
      Date.now() - createdMs < OAUTH_SIGNUP_WINDOW_MS &&
      signupSentFor.current !== userId &&
      !signupAlreadyTracked(userId)
    ) {
      signupSentFor.current = userId;
      trackSignup(userId, provider);
    }

    let cancelled = false;
    void fetch("/api/subscription/status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { plan?: string; status?: string; billingCycle?: string; seats?: number } | null) => {
        if (cancelled || !data) return;
        setPlanTraits(userId, {
          plan: String(data.plan ?? "trial"),
          plan_status: String(data.status ?? "none"),
          billing_cycle: String(data.billingCycle ?? "monthly"),
          seats: Number(data.seats ?? 1),
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [userId, createdAt, provider, currentRole, consentVersion]);

  return null;
}
