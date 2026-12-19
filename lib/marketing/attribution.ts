/**
 * First-touch attribution for marketing forms (browser only).
 *
 * The visitor often lands on one page with utm_* params and fills the form
 * on another, so the landing params and external referrer are kept in
 * sessionStorage on first load and read back when a form submits.
 */

export const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'] as const;
export type UtmKey = (typeof UTM_KEYS)[number];
export type Attribution = Partial<Record<UtmKey | 'referrer' | 'landing_url', string>>;

const STORAGE_KEY = 'gd_attribution';

function readStored(): Attribution {
  try {
    return JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? '{}') as Attribution;
  } catch {
    return {};
  }
}

/** Call once per page view. Keeps the first set of UTMs / external referrer seen in this session. */
export function captureAttribution(): void {
  if (typeof window === 'undefined') return;
  const stored = readStored();
  const params = new URLSearchParams(window.location.search);
  const next: Attribution = { ...stored };

  const hasUtm = UTM_KEYS.some((k) => params.get(k));
  if (hasUtm && !UTM_KEYS.some((k) => stored[k])) {
    for (const k of UTM_KEYS) {
      const v = params.get(k);
      if (v) next[k] = v.slice(0, 200);
    }
  }
  if (!stored.referrer && document.referrer) {
    try {
      if (new URL(document.referrer).host !== window.location.host) next.referrer = document.referrer.slice(0, 2000);
    } catch {
      /* ignore malformed referrer */
    }
  }
  if (!stored.landing_url) next.landing_url = window.location.href.slice(0, 2000);

  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* storage disabled — form falls back to the current URL */
  }
}

/** Attribution for a form submit: current-URL UTMs win, then first-touch values. */
export function readAttribution(): Attribution {
  if (typeof window === 'undefined') return {};
  captureAttribution();
  const stored = readStored();
  const params = new URLSearchParams(window.location.search);
  const out: Attribution = { ...stored };
  for (const k of UTM_KEYS) {
    const v = params.get(k);
    if (v) out[k] = v.slice(0, 200);
  }
  if (!out.referrer && document.referrer) out.referrer = document.referrer.slice(0, 2000);
  return out;
}
