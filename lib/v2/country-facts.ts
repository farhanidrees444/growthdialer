/**
 * What a country offers and asks for when a user gets a phone number there.
 * Read from the voice service and shown in plain words. Internal names never reach the user.
 */
import { readVoiceApiKey } from '@/lib/voice/read-env';
import { calculateRetailPrice } from '@/lib/pricing/calculate-price';

const API = 'https://api.telnyx.com/v2';

export interface CountryNeed { label: string; kind: 'address' | 'document' | 'details' }
export interface CountryFacts {
  country: string;
  /** Local numbers can be bought there right now. */
  available: boolean;
  /** Price per month a user pays, or null when unknown. */
  monthly: number | null;
  calls: boolean;
  texts: boolean;
  /** What must be handed in before a number there works. Empty means nothing. */
  needs: CountryNeed[];
}

const cache = new Map<string, { at: number; facts: CountryFacts }>();
const HOUR = 3_600_000;

/** Pure: the two service answers turned into facts. Kept separate so it can be tested without the network. */
export function readCountryFacts(country: string, numbers: unknown, requirements: unknown): CountryFacts {
  const list = Array.isArray((numbers as { data?: unknown[] } | null)?.data) ? (numbers as { data: Array<Record<string, unknown>> }).data : [];
  const first = list[0];
  const features = new Set(
    (Array.isArray(first?.features) ? (first.features as Array<{ name?: string } | string>) : [])
      .map((f) => (typeof f === 'string' ? f : f?.name ?? '').toLowerCase()),
  );
  const cost = Number((first?.cost_information as { monthly_cost?: string } | undefined)?.monthly_cost);

  const groups = Array.isArray((requirements as { data?: unknown[] } | null)?.data) ? (requirements as { data: Array<Record<string, unknown>> }).data : [];
  const needs: CountryNeed[] = [];
  const add = (t: Record<string, unknown>) => {
    const label = [t.label, t.name].find((v): v is string => typeof v === 'string' && v.trim().length > 0)?.trim() ?? '';
    if (!label || needs.some((n) => n.label.toLowerCase() === label.toLowerCase())) return;
    const type = String(t.field_type ?? t.type ?? '').toLowerCase();
    needs.push({ label, kind: type === 'address' ? 'address' : type === 'document' ? 'document' : 'details' });
  };
  const listOf = (v: unknown) => (Array.isArray(v) ? (v as Array<Record<string, unknown>>) : []);
  // The service lists what is asked per country, and repeats it on each number it offers.
  for (const g of groups) {
    if (g.action && g.action !== 'ordering') continue;
    if (g.phone_number_type && g.phone_number_type !== 'local') continue;
    for (const t of [...listOf(g.requirements_types), ...listOf(g.regulatory_requirements)]) add(t);
  }
  for (const t of listOf(first?.regulatory_requirements)) add(t);
  return {
    country, available: list.length > 0,
    monthly: Number.isFinite(cost) && cost > 0 ? calculateRetailPrice(cost) : null,
    calls: features.size === 0 ? list.length > 0 : features.has('voice'),
    texts: features.has('sms'),
    needs,
  };
}

export async function countryFacts(countryCode: string): Promise<CountryFacts | null> {
  const country = countryCode.toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) return null;
  const hit = cache.get(country);
  if (hit && Date.now() - hit.at < HOUR) return hit.facts;
  const key = readVoiceApiKey();
  if (!key) return null;
  const get = async (path: string) => {
    const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(12_000) });
    if (!res.ok) { console.error('[country-facts] lookup failed:', path.split('?')[0], res.status, (await res.text()).slice(0, 200)); return null; }
    return res.json() as Promise<unknown>;
  };
  try {
    const [numbers, requirements] = await Promise.all([
      get(`/available_phone_numbers?filter[country_code]=${country}&filter[phone_number_type]=local&filter[limit]=1`),
      get(`/regulatory_requirements?filter[country_code]=${country}&filter[phone_number_type]=local&filter[action]=ordering`),
    ]);
    if (numbers === null && requirements === null) return null;
    const facts = readCountryFacts(country, numbers, requirements);
    cache.set(country, { at: Date.now(), facts });
    return facts;
  } catch (err) {
    console.error('[country-facts] lookup error:', country, err);
    return null;
  }
}
