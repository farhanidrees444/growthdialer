/**
 * Analytics consent (browser only, no dependencies so it can be unit tested).
 *
 * Product analytics and session replay start only after the visitor accepts.
 * Do-Not-Track / Global Privacy Control count as a refusal, and the banner is
 * not shown to those visitors. The choice is kept in localStorage; changing it
 * dispatches CONSENT_CHANGE_EVENT so listeners can start or stop analytics.
 */

export type ConsentChoice = 'granted' | 'denied';
export type ConsentState = ConsentChoice | 'unset';

/** Bump the suffix if the banner wording changes in a way that needs a new answer. */
export const CONSENT_STORAGE_KEY = 'gd_consent_v1';
export const CONSENT_CHANGE_EVENT = 'gd:consent-change';
export const CONSENT_OPEN_EVENT = 'gd:consent-open';

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function parseConsent(raw: string | null | undefined): ConsentState {
  return raw === 'granted' || raw === 'denied' ? raw : 'unset';
}

/** Final decision: a browser privacy signal always wins over a stored "granted". */
export function resolveConsent(stored: ConsentState, privacySignal: boolean): ConsentState {
  if (privacySignal) return 'denied';
  return stored;
}

/** The banner asks only when nothing is decided yet. */
export function shouldShowBanner(stored: ConsentState, privacySignal: boolean): boolean {
  return resolveConsent(stored, privacySignal) === 'unset';
}

export function browserPrivacySignal(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string };
  const win = (typeof window !== 'undefined' ? window : {}) as { doNotTrack?: string };
  const dnt = nav.doNotTrack ?? win.doNotTrack ?? nav.msDoNotTrack;
  return dnt === '1' || dnt === 'yes' || nav.globalPrivacyControl === true;
}

function storage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readStoredConsent(store: StorageLike | null = storage()): ConsentState {
  try {
    return parseConsent(store?.getItem(CONSENT_STORAGE_KEY));
  } catch {
    return 'unset';
  }
}

/** Choice made on this page, used when storage is blocked (private mode, strict settings). */
let pageChoice: ConsentChoice | null = null;

/** Stored choice, falling back to the choice made on this page. */
export function storedOrPageConsent(): ConsentState {
  const stored = readStoredConsent();
  return stored !== 'unset' ? stored : (pageChoice ?? 'unset');
}

/** Current decision for this browser. */
export function currentConsent(): ConsentState {
  return resolveConsent(storedOrPageConsent(), browserPrivacySignal());
}

export function saveConsent(choice: ConsentChoice, store: StorageLike | null = storage()): void {
  pageChoice = choice;
  try {
    store?.setItem(CONSENT_STORAGE_KEY, choice);
  } catch {
    /* storage blocked: the choice lasts for this page only */
  }
  if (typeof window !== 'undefined') {
    // Listeners get the effective answer: a browser privacy signal wins over an accept.
    const detail: ConsentChoice = browserPrivacySignal() ? 'denied' : choice;
    window.dispatchEvent(new CustomEvent<ConsentChoice>(CONSENT_CHANGE_EVENT, { detail }));
  }
}

/** Run `fn` with every later choice, made here or in another tab. Returns an unsubscribe function. */
export function onConsentChange(fn: (choice: ConsentChoice) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    const choice = (e as CustomEvent<ConsentChoice>).detail;
    if (choice === 'granted' || choice === 'denied') fn(choice);
  };
  const otherTab = (e: StorageEvent) => {
    if (e.key !== CONSENT_STORAGE_KEY) return;
    const choice = resolveConsent(parseConsent(e.newValue), browserPrivacySignal());
    if (choice !== 'unset') fn(choice);
  };
  window.addEventListener(CONSENT_CHANGE_EVENT, handler);
  window.addEventListener('storage', otherTab);
  return () => {
    window.removeEventListener(CONSENT_CHANGE_EVENT, handler);
    window.removeEventListener('storage', otherTab);
  };
}

/** Reopen the banner (footer "Cookie settings" link). */
export function openConsentSettings(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CONSENT_OPEN_EVENT));
}
