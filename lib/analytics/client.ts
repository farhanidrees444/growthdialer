/**
 * Browser analytics (product analytics only — errors stay in the error tracker).
 *
 * Safe by default:
 * - no-op when no key is set (see posthogKey), outside the browser, until the
 *   visitor accepts the cookie banner, or when the visitor sends
 *   Do-Not-Track / Global Privacy Control (see ./consent);
 * - session replay masks every input and all text, and blocks media;
 * - autocapture never records element text or attributes;
 * - every event, pageview and person property passes through `scrubCapture`.
 */
import posthog, { type CaptureResult } from 'posthog-js';
import { scrubProperties, sanitizeUrl } from './privacy';
import { googleEvent, googleId, initGoogle, stopGoogle } from './google';
import { browserPrivacySignal, currentConsent } from './consent';
import { WORKSPACE_GROUP, type AnalyticsEventName, type AnalyticsEvents, type DialMode, type FirstTouch } from './events';

const DEFAULT_HOST = 'https://us.i.posthog.com';
const FIRST_TOUCH_KEY = 'gd_first_touch';
const IDENTIFIED_KEY = 'gd_analytics_uid';
const SIGNUP_FLAG_PREFIX = 'gd_signup_tracked:';

let initialized = false;
/** Anything at all is listening. */
let counting = false;
let activeDialMode: DialMode | null = null;

function posthogKey(): string {
  // Two names for one key: ours, and the one the hosting marketplace fills in. Written out in full so the build can inline them.
  return process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim() || process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim() || '';
}

/**
 * The landing URL and referrer as first seen, kept in memory only, so first
 * touch is still right when the visitor accepts on a later page.
 */
const landing: { search: string; referrer: string; path: string } | null =
  typeof window !== 'undefined'
    ? { search: window.location.search, referrer: document.referrer, path: window.location.pathname }
    : null;

function safeStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** before_send hook: scrub properties, person properties and URLs on every event. */
function scrubCapture(cr: CaptureResult | null): CaptureResult | null {
  if (!cr) return cr;
  // `token` is our own public project key. Without it the event is refused, so it goes back in after the scrub.
  const { token } = cr.properties;
  cr.properties = { ...scrubProperties(cr.properties), token };
  if (cr.$set) cr.$set = scrubProperties(cr.$set);
  if (cr.$set_once) cr.$set_once = scrubProperties(cr.$set_once);
  return cr;
}

/** Store first-touch attribution once, before anything else rewrites the URL. */
function recordFirstTouch() {
  const storage = safeStorage();
  if (!storage || storage.getItem(FIRST_TOUCH_KEY)) return;
  const params = new URLSearchParams(landing?.search ?? window.location.search);
  const touch: FirstTouch = {};
  for (const key of ['source', 'medium', 'campaign', 'term', 'content'] as const) {
    const value = params.get(`utm_${key}`)?.slice(0, 120);
    if (value) touch[`first_utm_${key}`] = value;
  }
  try {
    const referrer = landing?.referrer ?? document.referrer;
    if (referrer) {
      const host = new URL(referrer).hostname;
      if (host && host !== window.location.hostname) touch.first_referring_domain = host;
    }
  } catch {
    /* ignore malformed referrer */
  }
  touch.first_landing_path = sanitizeUrl(landing?.path ?? window.location.pathname);
  storage.setItem(FIRST_TOUCH_KEY, JSON.stringify(touch));
}

export function getFirstTouch(): FirstTouch {
  try {
    const raw = safeStorage()?.getItem(FIRST_TOUCH_KEY);
    return raw ? (JSON.parse(raw) as FirstTouch) : {};
  } catch {
    return {};
  }
}

let optedOut = false;

/**
 * Called from instrumentation-client.ts on load and again when the visitor
 * accepts the cookie banner. Does nothing without consent.
 */
export function initAnalytics() {
  if (typeof window === 'undefined') return;
  if (currentConsent() !== 'granted') return;
  if (counting) {
    if (optedOut) {
      try {
        initGoogle();
        if (initialized) posthog.opt_in_capturing();
        optedOut = false;
      } catch {
        /* ignore */
      }
    }
    return;
  }
  const key = posthogKey();
  if ((!key && !googleId()) || browserPrivacySignal()) return;

  try {
    recordFirstTouch();
    counting = initGoogle();
    if (!key) return;
    posthog.init(key, {
      api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST?.trim() || DEFAULT_HOST,
      ui_host: process.env.NEXT_PUBLIC_POSTHOG_UI_HOST?.trim() || undefined,
      person_profiles: 'identified_only',
      capture_pageview: 'history_change',
      capture_pageleave: 'if_capture_pageview',
      respect_dnt: true,
      capture_exceptions: false,
      autocapture: true,
      mask_all_text: true,
      mask_all_element_attributes: true,
      mask_personal_data_properties: true,
      session_recording: {
        maskAllInputs: true,
        maskTextSelector: '*',
        blockSelector: 'audio, video, [data-analytics-block]',
        recordHeaders: false,
        recordBody: false,
      },
      before_send: scrubCapture,
    });
    initialized = true;
    counting = true;
  } catch {
    // Analytics must never break the app.
  }
}

/** Called when the visitor declines after having accepted: stop capture and forget the visitor id. */
export function stopAnalytics() {
  if (!counting || optedOut) return;
  try {
    stopGoogle();
    if (initialized) {
      posthog.opt_out_capturing();
      posthog.reset();
    }
  } catch {
    /* ignore */
  }
  optedOut = true;
}

export function analyticsEnabled(): boolean {
  return counting && !optedOut;
}

/** Capture a typed product event. No-op when analytics is disabled. */
export function track<E extends AnalyticsEventName>(event: E, properties: AnalyticsEvents[E]) {
  if (!analyticsEnabled()) return;
  try {
    const mode = activeDialMode;
    const props = { ...(properties as Record<string, unknown>) };
    if (mode && (event === 'call_connected' || event === 'call_dispositioned') && !props.mode) props.mode = mode;
    googleEvent(event, props);
    if (initialized) posthog.capture(event, scrubProperties(props));
  } catch {
    /* ignore */
  }
}

/* ── Dial session context (lets call events carry the dialing mode) ───────── */

export function startDialSession(mode: DialMode, lines: number) {
  activeDialMode = mode;
  track('dial_session_started', { mode, lines: Math.max(1, Math.round(lines)) });
}

/** Manual dialing has no explicit session: the first manual call starts one. */
export function noteManualDial() {
  if (activeDialMode) return;
  startDialSession('manual', 1);
}

export function endDialSession(mode: DialMode) {
  if (activeDialMode === mode) activeDialMode = null;
}

/* ── Identity ──────────────────────────────────────────────────────────────── */

export interface IdentifyInput {
  userId: string;
  signupAt?: string | null;
  role?: string | null;
  authMethod?: string | null;
}

/**
 * Identify with safe traits only (no email/name). The account is the
 * workspace in single-user mode, so the workspace group key is the user id.
 */
export function identifyUser({ userId, signupAt, role, authMethod }: IdentifyInput) {
  if (!analyticsEnabled() || !userId) return;
  try {
    const storage = safeStorage();
    const previous = storage?.getItem(IDENTIFIED_KEY);
    if (previous && previous !== userId) posthog.reset();
    const workspaceId = userId;
    posthog.identify(
      userId,
      { role: role ?? 'owner', workspace_id: workspaceId, auth_method: authMethod ?? undefined },
      { signup_at: signupAt ?? undefined, ...getFirstTouch() },
    );
    posthog.group(WORKSPACE_GROUP, workspaceId, { workspace_type: 'personal' });
    storage?.setItem(IDENTIFIED_KEY, userId);
  } catch {
    /* ignore */
  }
}

export interface PlanTraits {
  plan: string;
  plan_status: string;
  billing_cycle: string;
  seats: number;
}

export function setPlanTraits(userId: string, traits: PlanTraits) {
  if (!analyticsEnabled() || !userId) return;
  try {
    posthog.setPersonProperties({ ...traits });
    posthog.group(WORKSPACE_GROUP, userId, { ...traits });
  } catch {
    /* ignore */
  }
}

/** Fire signed_up (+ workspace_created) at most once per user per browser. */
export function trackSignup(userId: string, method: string) {
  const storage = safeStorage();
  const flag = `${SIGNUP_FLAG_PREFIX}${userId}`;
  if (!analyticsEnabled() || storage?.getItem(flag)) return;
  storage?.setItem(flag, '1');
  identifyUser({ userId, signupAt: new Date().toISOString(), authMethod: method });
  track('signed_up', { method, ...getFirstTouch() });
  track('workspace_created', { workspace_type: 'personal' });
}

export function signupAlreadyTracked(userId: string): boolean {
  return Boolean(safeStorage()?.getItem(`${SIGNUP_FLAG_PREFIX}${userId}`));
}

/** Call on logout so the next user on this browser is not merged into this one. */
export function resetAnalytics() {
  activeDialMode = null;
  safeStorage()?.removeItem(IDENTIFIED_KEY);
  if (!initialized) return;
  try {
    posthog.reset();
  } catch {
    /* ignore */
  }
}
