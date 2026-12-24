// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";
import { googlePage } from "./lib/analytics/google";
import { initAnalytics } from "./lib/analytics/client";

Sentry.init({
  dsn: "https://60fb19c95d0013b0e7eb4323b7018b7d@o4511438645624832.ingest.us.sentry.io/4511438647197696",

  // One page load in ten is timed. Errors are always sent.
  tracesSampleRate: 0.1,
  // Enable logs to be sent to Sentry
  enableLogs: true,

  // Define how likely Replay events are sampled.
  // This sets the sample rate to be 10%. You may want this to be 100% while
  // in development and sample at a lower rate in production
  replaysSessionSampleRate: 0.1,

  // Define how likely Replay events are sampled when an error occurs.
  replaysOnErrorSampleRate: 1.0,

  // Enable sending user PII (Personally Identifiable Information)
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/configuration/options/#sendDefaultPii
  sendDefaultPii: false, // no IPs, cookies or user PII in error reports
});

// The session recorder is large, so it loads after the page is up and running.
const addReplay = () => {
  void import("./lib/analytics/replay").then((m) => Sentry.addIntegration(m.replayIntegration())).catch(() => undefined);
};
const whenQuiet = () => ("requestIdleCallback" in window ? window.requestIdleCallback(addReplay, { timeout: 8000 }) : setTimeout(addReplay, 3000));
if (document.readyState === "complete") whenQuiet();
else window.addEventListener("load", whenQuiet, { once: true });

// Product analytics (no-op without NEXT_PUBLIC_POSTHOG_KEY or with DNT/GPC set).
initAnalytics();

export function onRouterTransitionStart(...args: Parameters<typeof Sentry.captureRouterTransitionStart>) {
  Sentry.captureRouterTransitionStart(...args);
  googlePage(args[0]);
}
