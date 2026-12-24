/**
 * Website and product numbers in Google Analytics. Counts only on growthdialer.com and its app, so test copies stay out.
 * Sends page addresses without their query (campaign names stay) and the coarse events of events.ts, nothing about leads or calls.
 * Visitors from the EEA, the UK and Switzerland are counted without cookies: we have no consent banner.
 */
import { sanitizeUrl, scrubProperties } from './privacy.ts';

type Gtag = (...args: unknown[]) => void;
type Win = Window & { dataLayer?: unknown[]; gtag?: Gtag };

/** Google has its own names for some events. They fill its ready-made reports. */
const GOOGLE_NAME: Record<string, string> = { signed_up: 'sign_up', checkout_started: 'begin_checkout', plan_bought: 'purchase' };
const NO_COOKIES = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'GB', 'CH'];

/** Public, like on any website. NEXT_PUBLIC_GA_ID replaces it. */
const OUR_ID = 'G-F3MP7DFMRM';
const OURS = /(^|\.)growthdialer\.com$/;

let on = false;

export const googleId = (): string => {
  if (typeof window === 'undefined' || !OURS.test(window.location.hostname)) return '';
  const id = process.env.NEXT_PUBLIC_GA_ID?.trim() || OUR_ID;
  return /^G-[A-Z0-9]{6,14}$/.test(id) ? id : '';
};
export const googleName = (event: string): string => GOOGLE_NAME[event] ?? event;

export function initGoogle(): boolean {
  const id = googleId();
  if (on || !id || typeof document === 'undefined') return on;
  const w = window as Win;
  w.dataLayer = w.dataLayer ?? [];
  // Google reads the arguments object itself, so this cannot be an arrow function with an array.
  w.gtag = function gtag() { w.dataLayer!.push(arguments); }; // eslint-disable-line prefer-rest-params
  const noAds = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
  w.gtag('consent', 'default', { ...noAds, analytics_storage: 'denied', region: NO_COOKIES });
  w.gtag('consent', 'default', { ...noAds, analytics_storage: 'granted' });
  w.gtag('js', new Date());
  w.gtag('config', id, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, page_referrer: sanitizeUrl(document.referrer) });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
  document.head.appendChild(script);
  on = true;
  googlePage(window.location.href);
  return true;
}

export function googlePage(url: string): void {
  if (!on) return;
  const page = sanitizeUrl(new URL(url, window.location.origin).href);
  // Set first, so events after this page carry the clean address too.
  (window as Win).gtag?.('set', { page_location: page });
  (window as Win).gtag?.('event', 'page_view', { page_location: page });
}

export function googleEvent(event: string, props: Record<string, unknown>): void {
  if (on) (window as Win).gtag?.('event', googleName(event), scrubProperties(props));
}
