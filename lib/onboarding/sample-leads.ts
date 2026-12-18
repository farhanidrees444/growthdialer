import { isSamplePhone } from '@/lib/compliance/dial-rules';

export { isSamplePhone };

/** Tag + source written on every onboarding sample lead. */
export const SAMPLE_LEAD_TAG = 'sample';
export const SAMPLE_LEAD_SOURCE = 'sample';

/**
 * Three clearly-labelled practice leads. Numbers are in the North American
 * fictional range (555-0100..0199) and are blocked by the dial guard, so they
 * can be browsed in the dialer but never called.
 */
export const SAMPLE_LEADS = [
  {
    first_name: 'Alex',
    last_name: 'Rivera (Sample)',
    company: 'Sample Co — practice lead',
    title: 'Head of Sales',
    phone: '+12025550101',
  },
  {
    first_name: 'Jordan',
    last_name: 'Lee (Sample)',
    company: 'Demo Logistics — practice lead',
    title: 'Operations Director',
    phone: '+12025550102',
  },
  {
    first_name: 'Sam',
    last_name: 'Patel (Sample)',
    company: 'Example Health — practice lead',
    title: 'VP Growth',
    phone: '+12025550103',
  },
] as const;

export const SAMPLE_LEAD_NOTE =
  'Sample lead for exploring GrowthDialer. The phone number is fictional and cannot be dialed — delete this lead any time.';

export function isSampleLead(lead: { phone?: string | null; tags?: string[] | null; source?: string | null } | null | undefined): boolean {
  if (!lead) return false;
  if (isSamplePhone(lead.phone)) return true;
  if (lead.source === SAMPLE_LEAD_SOURCE) return true;
  return Array.isArray(lead.tags) && lead.tags.includes(SAMPLE_LEAD_TAG);
}

/** Client helper: insert the sample list. Returns number inserted, or throws with a user-facing message. */
export async function insertSampleLeads(
  fetcher: (input: string, init?: RequestInit) => Promise<Response>,
): Promise<number> {
  const res = await fetcher('/api/leads/sample', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  const body = (await res.json().catch(() => ({}))) as { inserted?: number; error?: string };
  if (!res.ok) throw new Error(body.error ?? 'Could not add the sample list. Please try again.');
  return body.inserted ?? 0;
}
