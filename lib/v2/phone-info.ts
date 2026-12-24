/**
 * What a phone number says about itself: its country (for the flag), how to write it,
 * roughly where it is, and the time there. Everything comes from the number, never from a guess.
 */
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { getAreaInfo } from '../utils/timezone.ts';

export interface PhoneInfo {
  /** Two-letter country code, or null when the number does not say. */
  country: string | null;
  /** The number as people write it. US and Canada in local style, everyone else international. */
  text: string;
  /** State, province or country. Empty when unknown. */
  place: string;
  /** Short code used by the location filter, for example US-CA. */
  area: string | null;
  timeZone: string | null;
}

const STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DC: 'Washington DC',
  DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', IA: 'Iowa', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', KS: 'Kansas',
  KY: 'Kentucky', LA: 'Louisiana', MA: 'Massachusetts', MD: 'Maryland', ME: 'Maine', MI: 'Michigan', MN: 'Minnesota', MO: 'Missouri',
  MS: 'Mississippi', MT: 'Montana', NC: 'North Carolina', ND: 'North Dakota', NE: 'Nebraska', NH: 'New Hampshire', NJ: 'New Jersey',
  NM: 'New Mexico', NV: 'Nevada', NY: 'New York', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', PR: 'Puerto Rico',
  RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VA: 'Virginia',
  VT: 'Vermont', WA: 'Washington', WI: 'Wisconsin', WV: 'West Virginia', WY: 'Wyoming',
};

/** Canada shares +1 with the US, so the area code decides. */
const CANADA: Array<[string, string, string, string]> = [
  ['BC', 'British Columbia', 'America/Vancouver', '236 250 604 672 778'],
  ['AB', 'Alberta', 'America/Edmonton', '368 403 587 780 825'],
  ['SK', 'Saskatchewan', 'America/Regina', '306 474 639'],
  ['MB', 'Manitoba', 'America/Winnipeg', '204 431 584'],
  ['ON', 'Ontario', 'America/Toronto', '226 249 289 343 365 382 416 437 519 548 613 647 683 705 742 753 807 905 942'],
  ['QC', 'Quebec', 'America/Toronto', '263 354 367 418 438 450 468 514 579 581 819 873'],
  ['NB', 'New Brunswick', 'America/Moncton', '428 506'],
  ['NS', 'Nova Scotia', 'America/Halifax', '782 902'],
  ['NL', 'Newfoundland', 'America/St_Johns', '709 879'],
  ['YT', 'Northern Canada', 'America/Whitehorse', '867'],
];
const CANADA_BY_CODE = new Map(CANADA.flatMap(([code, name, tz, list]) => list.split(' ').map((ac) => [ac, { code, name, tz }] as const)));

/** Countries with one time zone. Larger ones are left out: their numbers do not say where the person is. */
const ZONES: Record<string, string> = {
  GB: 'Europe/London', IE: 'Europe/Dublin', DE: 'Europe/Berlin', FR: 'Europe/Paris', ES: 'Europe/Madrid', IT: 'Europe/Rome', NL: 'Europe/Amsterdam',
  BE: 'Europe/Brussels', LU: 'Europe/Luxembourg', CH: 'Europe/Zurich', AT: 'Europe/Vienna', SE: 'Europe/Stockholm', NO: 'Europe/Oslo',
  DK: 'Europe/Copenhagen', FI: 'Europe/Helsinki', PL: 'Europe/Warsaw', PT: 'Europe/Lisbon', CZ: 'Europe/Prague', HU: 'Europe/Budapest',
  RO: 'Europe/Bucharest', GR: 'Europe/Athens', TR: 'Europe/Istanbul', IL: 'Asia/Jerusalem', AE: 'Asia/Dubai', SA: 'Asia/Riyadh',
  QA: 'Asia/Qatar', KW: 'Asia/Kuwait', PK: 'Asia/Karachi', IN: 'Asia/Kolkata', BD: 'Asia/Dhaka', LK: 'Asia/Colombo', SG: 'Asia/Singapore',
  MY: 'Asia/Kuala_Lumpur', TH: 'Asia/Bangkok', PH: 'Asia/Manila', HK: 'Asia/Hong_Kong', TW: 'Asia/Taipei', JP: 'Asia/Tokyo', KR: 'Asia/Seoul',
  CN: 'Asia/Shanghai', NZ: 'Pacific/Auckland', ZA: 'Africa/Johannesburg', NG: 'Africa/Lagos', KE: 'Africa/Nairobi', EG: 'Africa/Cairo',
  GH: 'Africa/Accra', MA: 'Africa/Casablanca', CO: 'America/Bogota', PE: 'America/Lima', AR: 'America/Argentina/Buenos_Aires',
};

export function countryName(code: string | null): string {
  if (!code) return '';
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code; } catch { return code; }
}

const cache = new Map<string, PhoneInfo>();

export function phoneInfo(phone: string | null | undefined): PhoneInfo {
  const raw = (phone ?? '').trim();
  const hit = cache.get(raw);
  if (hit) return hit;
  const info = read(raw);
  if (cache.size > 6000) cache.clear();
  cache.set(raw, info);
  return info;
}

function read(raw: string): PhoneInfo {
  const none: PhoneInfo = { country: null, text: raw, place: '', area: null, timeZone: null };
  if (!/^\+\d{7,15}$/.test(raw)) return none;
  const nanp = raw.match(/^\+1(\d{3})(\d{3})(\d{4})$/);
  if (nanp) {
    const text = `(${nanp[1]}) ${nanp[2]}-${nanp[3]}`;
    const ca = CANADA_BY_CODE.get(nanp[1]);
    if (ca) return { country: 'CA', text, place: ca.name, area: `CA-${ca.code}`, timeZone: ca.tz };
    const us = getAreaInfo(raw);
    if (us) return { country: 'US', text, place: STATES[us.state] ?? us.state, area: `US-${us.state}`, timeZone: us.tz };
    if (/^(800|833|844|855|866|877|888)$/.test(nanp[1])) return { country: 'US', text, place: 'Toll-free', area: null, timeZone: null };
  }
  const parsed = parsePhoneNumberFromString(raw);
  if (!parsed) return none;
  const country = parsed.country ?? (nanp ? 'US' : null);
  return {
    country, text: parsed.formatInternational(), place: countryName(country), area: country,
    timeZone: country ? ZONES[country] ?? null : null,
  };
}

/** The time there, for example 9:24 AM. Empty when the number does not say where it is. */
export function timeThere(timeZone: string | null, now: Date = new Date()): string {
  if (!timeZone) return '';
  return now.toLocaleTimeString('en-US', { timeZone, hour: 'numeric', minute: '2-digit' });
}

/** 8 AM to 9 PM where they are, or the shorter day the user chose. True when the place is unknown, as on the calling rules. */
export function insideCallingHours(timeZone: string | null, now: Date = new Date(), hours: { from: number; to: number } = { from: 8, to: 21 }): boolean {
  if (!timeZone) return true;
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(now));
  return hour >= hours.from && hour < hours.to;
}
