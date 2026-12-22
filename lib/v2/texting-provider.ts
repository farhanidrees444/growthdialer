/**
 * Texting registration with the carriers, through the voice/SMS provider.
 * Internal only: nothing here is shown to users as-is.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { telephonyRequest, TelephonyHttpError } from '@/lib/telephony/telnyx/http';
import type { Business, UseCase } from '@/lib/v2/messaging-form';

type Row = {
  user_id: string; status: string; business: unknown; use_case: unknown;
  provider_brand_id: string | null; provider_campaign_id: string | null;
};
type Data = { data?: Record<string, unknown> } & Record<string, unknown>;
const pick = (res: Data) => (res.data && typeof res.data === 'object' ? res.data : res) as Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** Who may send a registration to the carriers. Off unless switched on in the server settings. */
export function canSubmitRegistration(userId: string): boolean {
  const allowed = (process.env.TEXTING_SUBMIT_USER_IDS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return allowed.includes('all') || allowed.includes(userId);
}

function brandBody(b: Business) {
  return {
    entityType: b.entityType, displayName: b.brandName, companyName: b.legalName,
    ein: `${b.ein.slice(0, 2)}-${b.ein.slice(2)}`,
    phone: b.phone.replace(/[^\d+]/g, ''), email: b.email, website: b.website,
    street: b.street, city: b.city, state: b.state, postalCode: b.postalCode, country: 'US',
    vertical: b.industry,
  };
}

function campaignBody(brandId: string, b: Business, u: UseCase) {
  return {
    brandId,
    usecase: u.useCase === 'MIXED' ? 'LOW_VOLUME' : u.useCase,
    description: u.description, messageFlow: u.optIn, sample1: u.sample1, sample2: u.sample2,
    helpMessage: `${b.brandName}: for help email ${b.email}. Reply STOP to opt out.`,
    optinKeywords: 'START,YES', optoutKeywords: 'STOP,UNSUBSCRIBE', helpKeywords: 'HELP',
    subscriberOptin: true, subscriberOptout: true, subscriberHelp: true,
    embeddedLink: u.hasLinks, embeddedPhone: u.hasPhone, numberPool: false, ageGated: false,
  };
}

/** A short, vendor-free reason a user can act on. The raw provider text only goes to the server log. */
function plainReason(err: unknown, fallback: string): string {
  if (err instanceof TelephonyHttpError) {
    console.error('[texting-registration] provider refused:', err.status, err.body.slice(0, 600));
    if (err.status === 400 || err.status === 422) return 'Some details were not accepted. Check that the legal name, EIN and address match your official records exactly.';
  } else {
    console.error('[texting-registration] provider call failed:', err);
  }
  return fallback;
}

type Next = { status: string; reason: string | null; patch?: Record<string, unknown> };

function brandOutcome(identity: string): 'verified' | 'failed' | 'pending' {
  if (identity === 'VERIFIED' || identity === 'VETTED_VERIFIED') return 'verified';
  if (identity === 'UNVERIFIED') return 'failed';
  return 'pending';
}

async function startCampaign(brandId: string, b: Business, u: UseCase): Promise<Next> {
  try {
    const res = pick(await telephonyRequest<Data>('/10dlc/campaignBuilder', { method: 'POST', body: JSON.stringify(campaignBody(brandId, b, u)) }));
    const campaignId = str(res.campaignId);
    if (!campaignId) throw new Error('no campaign id in response');
    return { status: 'campaign_pending', reason: null, patch: { provider_campaign_id: campaignId } };
  } catch (err) {
    return { status: 'rejected', reason: plainReason(err, 'Your use case could not be sent for review. Try again in a few minutes.') };
  }
}

/** First send, or send again after fixing a rejection. */
export async function submitRegistration(row: Row, b: Business, u: UseCase): Promise<Next> {
  let brandId = row.provider_brand_id;
  try {
    let identity = '';
    if (!brandId) {
      const res = pick(await telephonyRequest<Data>('/10dlc/brand', { method: 'POST', body: JSON.stringify(brandBody(b)) }));
      brandId = str(res.brandId);
      identity = str(res.identityStatus);
      if (!brandId) throw new Error('no brand id in response');
    } else if (row.status === 'brand_failed') {
      const res = pick(await telephonyRequest<Data>(`/10dlc/brand/${brandId}`, { method: 'PUT', body: JSON.stringify(brandBody(b)) }));
      identity = str(res.identityStatus);
    } else {
      identity = str(pick(await telephonyRequest<Data>(`/10dlc/brand/${brandId}`)).identityStatus);
    }
    const outcome = brandOutcome(identity);
    if (outcome === 'failed') return { status: 'brand_failed', reason: 'Your business could not be verified. The legal name, EIN and address must match your official records exactly.', patch: { provider_brand_id: brandId } };
    if (outcome === 'pending') return { status: 'brand_pending', reason: null, patch: { provider_brand_id: brandId } };
    const next = await startCampaign(brandId, b, u);
    return { ...next, patch: { provider_brand_id: brandId, ...(next.patch ?? {}) } };
  } catch (err) {
    return {
      status: brandId ? 'brand_failed' : row.status,
      reason: plainReason(err, 'We could not send your registration right now. Nothing was charged. Try again in a few minutes.'),
      patch: brandId ? { provider_brand_id: brandId } : undefined,
    };
  }
}

/** Ask the provider where a registration in review stands. Returns null when nothing changed. */
export async function refreshRegistration(row: Row, b: Business, u: UseCase, service: SupabaseClient): Promise<Next | null> {
  try {
    if (row.status === 'brand_pending' && row.provider_brand_id) {
      const outcome = brandOutcome(str(pick(await telephonyRequest<Data>(`/10dlc/brand/${row.provider_brand_id}`)).identityStatus));
      if (outcome === 'pending') return null;
      if (outcome === 'failed') return { status: 'brand_failed', reason: 'Your business could not be verified. The legal name, EIN and address must match your official records exactly.' };
      return startCampaign(row.provider_brand_id, b, u);
    }
    if (row.status === 'campaign_pending' && row.provider_campaign_id) {
      const res = pick(await telephonyRequest<Data>(`/10dlc/campaignBuilder/${row.provider_campaign_id}`));
      const state = (str(res.campaignStatus) || str(res.status)).toUpperCase();
      if (state === 'ACTIVE') {
        await linkNumbers(row.user_id, row.provider_campaign_id, service);
        return { status: 'approved', reason: null, patch: { approved_at: new Date().toISOString() } };
      }
      if (/REJECT|DECLIN|FAIL|TERMINAT/.test(state)) {
        console.error('[texting-registration] campaign not approved:', JSON.stringify(res).slice(0, 800));
        return { status: 'rejected', reason: 'The carriers did not approve this use case. Make the description, opt-in and example messages more specific, then submit again.' };
      }
    }
  } catch (err) {
    plainReason(err, '');
  }
  return null;
}

/** Tie every number the user owns to the approved campaign. Failures are logged, not shown. */
async function linkNumbers(userId: string, campaignId: string, service: SupabaseClient) {
  const { data } = await service.from('purchased_numbers').select('phone_number').eq('user_id', userId);
  for (const n of data ?? []) {
    const phoneNumber = str((n as { phone_number?: unknown }).phone_number);
    if (!phoneNumber) continue;
    try {
      await telephonyRequest('/10dlc/phoneNumberCampaign', { method: 'POST', body: JSON.stringify({ phoneNumber, campaignId }) });
    } catch (err) {
      plainReason(err, '');
    }
  }
}
