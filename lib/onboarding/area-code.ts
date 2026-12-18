/**
 * Best-guess US area code from the browser's IANA timezone. Used only to
 * pre-fill the number search during onboarding — never to purchase anything.
 * Returns null outside the US (or when the timezone is unavailable) so the
 * numbers page falls back to its normal country detection.
 */
const TIMEZONE_AREA_CODES: Record<string, { areaCode: string; label: string }> = {
  'America/New_York': { areaCode: '212', label: 'New York' },
  'America/Detroit': { areaCode: '313', label: 'Detroit' },
  'America/Indiana/Indianapolis': { areaCode: '317', label: 'Indianapolis' },
  'America/Kentucky/Louisville': { areaCode: '502', label: 'Louisville' },
  'America/Chicago': { areaCode: '312', label: 'Chicago' },
  'America/Denver': { areaCode: '303', label: 'Denver' },
  'America/Boise': { areaCode: '208', label: 'Boise' },
  'America/Phoenix': { areaCode: '602', label: 'Phoenix' },
  'America/Los_Angeles': { areaCode: '213', label: 'Los Angeles' },
  'America/Anchorage': { areaCode: '907', label: 'Anchorage' },
  'Pacific/Honolulu': { areaCode: '808', label: 'Honolulu' },
};

export interface LikelyAreaCode {
  country: 'US';
  areaCode: string;
  label: string;
}

export function areaCodeForTimezone(timeZone: string | null | undefined): LikelyAreaCode | null {
  if (!timeZone) return null;
  const hit = TIMEZONE_AREA_CODES[timeZone];
  return hit ? { country: 'US', ...hit } : null;
}

/** Client-only: resolves the browser timezone. Safe to call during render on the client. */
export function detectLikelyAreaCode(): LikelyAreaCode | null {
  try {
    return areaCodeForTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    return null;
  }
}

/** Deep link into the "Add new" number flow, pre-filtered when an area code is known. */
export function numbersPurchaseHref(likely: LikelyAreaCode | null): string {
  const params = new URLSearchParams({ tab: 'buy', from: 'onboarding' });
  if (likely) {
    params.set('country', likely.country);
    params.set('areaCode', likely.areaCode);
  }
  return `/numbers?${params.toString()}`;
}
