// This file configures the initialization of Sentry on the client.
// The added config here will be used whenever a users loads a page in their browser.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";
import { googlePage } from "./lib/analytics/google";
import { initAnalytics, stopAnalytics } from "./lib/analytics/client";
import { currentConsent, onConsentChange } from "./lib/analytics/consent";

Sentry.init({
  dsn: "https://60fb19c95d0013b0e7eb4323b7018b7d@o4511438645624832.ingest.us.sentry.io/4511438647197696",

  // Session replay is added only after the visitor accepts the cookie banner (below).
  integrations: [],

  // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
  tracesSampleRate: 1,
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

// Product analytics and session replay start only after cookie consent
// (PostHog needs a key, Google Analytics has its own built-in id; DNT/GPC turns both off).
let replayAdded = false;
let replayStopped = false;
function startConsentedTracking() {
  initAnalytics();
  if (!replayAdded) {
    replayAdded = true;
    try {
      Sentry.addIntegration(Sentry.replayIntegration());
    } catch {
      /* never break the app */
    }
  } else if (replayStopped) {
    // Accepted again after a decline: back to keeping replays of errors only.
    replayStopped = false;
    try {
      Sentry.getReplay()?.startBuffering();
    } catch {
      /* never break the app */
    }
  }
}

if (currentConsent() === "granted") startConsentedTracking();
onConsentChange((choice) => {
  if (choice === "granted") {
    startConsentedTracking();
  } else {
    stopAnalytics();
    replayStopped = replayAdded;
    try {
      Sentry.getReplay()?.stop();
    } catch {
      /* ignore */
    }
  }
});

export function onRouterTransitionStart(...args: Parameters<typeof Sentry.captureRouterTransitionStart>) {
  Sentry.captureRouterTransitionStart(...args);
  googlePage(args[0]);
}
