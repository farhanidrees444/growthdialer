"use client";

import posthog from "posthog-js";
import { PostHogProvider as PHProvider } from "posthog-js/react";
import type { ReactNode } from "react";
import { analyticsEnabled } from "@/lib/analytics/client";

/**
 * Exposes the shared client to `posthog-js/react` hooks. Initialization
 * happens in instrumentation-client.ts (before hydration), not here.
 */
export function PostHogProvider({ children }: { children: ReactNode }) {
  return <PHProvider client={posthog}>{children}</PHProvider>;
}

/** @deprecated use analyticsEnabled() from lib/analytics/client */
export const posthogEnabled = analyticsEnabled;
