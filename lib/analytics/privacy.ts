/**
 * Privacy guards shared by the browser and server analytics paths.
 *
 * Product analytics must never carry phone numbers, emails, lead/contact
 * details, call notes, transcripts or AI summaries. Typed events only pass
 * coarse, non-identifying values, and everything that leaves the app (typed
 * events, autocapture, pageviews, person properties) is run through these
 * scrubbers as a second line of defence.
 */

type Props = Record<string, unknown>;

/** Property keys that may hold PII or free text. Matched against non-`$` keys. */
const FORBIDDEN_KEY =
  /(phone|e164|msisdn|caller|callee|to_number|from_number|email|e_mail|first_?name|last_?name|full_?name|^name$|company|address|street|zip|postal|note|transcript|summary|bullet|objection|talking_point|next_step|message|body|content|csv|lead_?name|contact|password|token|secret|api_?key)/i;

/** Query params allowed to survive on captured URLs (attribution + plan selection only). */
const ALLOWED_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'plan',
  'cycle',
  'seats',
]);

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const ISO_DATE = /\d{4}-\d{2}-\d{2}(?:[T ][\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?/g;
const PHONE_LIKE = /(?:\+|%2B)?\d(?:[\s().-]?\d){6,14}/i;
const EMAIL_LIKE = /[^\s@/?#]+@[^\s@/?#]+\.[a-z]{2,}/i;

export const REDACTED = '[redacted]';

/** True when a string looks like it contains a phone number or email address. */
export function looksSensitive(value: string): boolean {
  if (EMAIL_LIKE.test(value)) return true;
  const withoutIds = value.replace(UUID, '').replace(ISO_DATE, '');
  return PHONE_LIKE.test(withoutIds);
}

function sanitizePath(path: string): string {
  return path
    .split('/')
    .map((segment) => {
      if (!segment) return segment;
      let decoded = segment;
      try {
        decoded = decodeURIComponent(segment);
      } catch {
        /* keep raw */
      }
      return looksSensitive(decoded) ? ':redacted' : segment;
    })
    .join('/');
}

/**
 * Strip query params (except attribution/plan params), hashes and any
 * phone/email-looking path segments from a URL or path.
 */
export function sanitizeUrl(raw: string): string {
  if (!raw || raw === '$direct') return raw;
  const isAbsolute = /^https?:\/\//i.test(raw);
  if (!isAbsolute && !raw.startsWith('/')) return looksSensitive(raw) ? REDACTED : raw;
  try {
    const url = new URL(raw, 'https://placeholder.invalid');
    const kept = new URLSearchParams();
    url.searchParams.forEach((value, key) => {
      if (ALLOWED_QUERY_PARAMS.has(key.toLowerCase()) && !looksSensitive(value)) kept.set(key, value);
    });
    const query = kept.toString();
    const path = sanitizePath(url.pathname);
    const base = isAbsolute ? `${url.origin}${path}` : path;
    return query ? `${base}?${query}` : base;
  } catch {
    return REDACTED;
  }
}

function scrubValue(key: string, value: unknown): unknown {
  if (typeof value === 'string') {
    if (/url|referrer|pathname/i.test(key)) return sanitizeUrl(value);
    return looksSensitive(value) ? REDACTED : value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => (typeof item === 'string' && looksSensitive(item) ? REDACTED : item));
  }
  return value;
}

/**
 * Remove PII-prone keys and redact phone/email-looking values.
 * `$`-prefixed PostHog internals are kept, but their URLs are sanitized.
 */
export function scrubProperties<T extends Props | undefined>(props: T): T {
  if (!props) return props;
  const out: Props = {};
  for (const [key, value] of Object.entries(props)) {
    const isInternal = key.startsWith('$');
    const isAttribution = /^(first_)?utm_[a-z]+$/.test(key);
    if (!isInternal && !isAttribution && FORBIDDEN_KEY.test(key)) continue;
    // Element text/attributes from autocapture are also masked via config.
    if (key === '$el_text') continue;
    if (key === '$elements' || key === '$elements_chain') {
      out[key] = value;
      continue;
    }
    out[key] = scrubValue(key, value);
  }
  return out as T;
}

/** Restrict free-form disposition strings to a safe slug. */
export function safeSlug(value: string | null | undefined, fallback = 'other'): string {
  const slug = (value ?? '').trim().toLowerCase();
  return /^[a-z][a-z0-9_]{0,39}$/.test(slug) ? slug : fallback;
}

/** European time zones that do not start with "Europe/". */
const EUROPE_ELSEWHERE = new Set(['Atlantic/Reykjavik', 'Atlantic/Canary', 'Atlantic/Madeira', 'Atlantic/Azores', 'Atlantic/Faroe', 'Atlantic/Faeroe', 'Arctic/Longyearbyen', 'Asia/Nicosia', 'Asia/Famagusta']);

/**
 * Visitors who are counted without cookies. Told from the browser's time zone, which can include
 * a few countries outside the EEA. An unknown zone counts as Europe.
 */
export function inCookielessRegion(zone = localZone()): boolean {
  return !zone || zone.startsWith('Europe/') || EUROPE_ELSEWHERE.has(zone);
}

function localZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {
    return '';
  }
}
