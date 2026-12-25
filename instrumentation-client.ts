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

// Product analytics and session replay start only after cookie consent
// (PostHog needs a key, Google Analytics has its own built-in id; DNT/GPC turns both off).
// Kept here instead of asking Sentry.getReplay(), which would pull the recorder into every page.
let replay: ReturnType<typeof import("./lib/analytics/replay").replayIntegration> | null = null;
let replayStopped = false;
let replayLoading = false;
// The recorder is large, so it is fetched after the page has loaded, and added only if the visitor still agrees.
function loadReplayWhenQuiet() {
  if (replayLoading) return;
  replayLoading = true;
  const add = () => {
    void import("./lib/analytics/replay")
      .then((m) => {
        if (replay || currentConsent() !== "granted") return;
        replay = m.replayIntegration();
        Sentry.addIntegration(replay);
      })
      .catch(() => undefined) // never break the app
      .finally(() => { replayLoading = false; });
  };
  const whenQuiet = () => {
    if ("requestIdleCallback" in window) window.requestIdleCallback(add, { timeout: 8000 });
    else setTimeout(add, 3000);
  };
  if (document.readyState === "complete") whenQuiet();
  else window.addEventListener("load", whenQuiet, { once: true });
}
function startConsentedTracking() {
  initAnalytics();
  if (!replay) {
    loadReplayWhenQuiet();
  } else if (replayStopped) {
    // Accepted again after a decline: back to keeping replays of errors only.
    replayStopped = false;
    try {
      replay.startBuffering();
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
    replayStopped = replay !== null;
    try {
      void replay?.stop();
    } catch {
      /* ignore */
    }
  }
});

export function onRouterTransitionStart(...args: Parameters<typeof Sentry.captureRouterTransitionStart>) {
  Sentry.captureRouterTransitionStart(...args);
  googlePage(args[0]);
}
