/**
 * Product analytics event dictionary (see docs/analytics.md).
 *
 * Properties are deliberately coarse: plan names, counts, modes and enum
 * values only. Never add phone numbers, emails, lead/contact fields, call
 * notes, transcripts or AI output here.
 */

export type DialMode = 'manual' | 'power' | 'parallel';
export type BillingCycleProp = 'monthly' | 'annual' | string;

export interface FirstTouch {
  first_utm_source?: string;
  first_utm_medium?: string;
  first_utm_campaign?: string;
  first_utm_term?: string;
  first_utm_content?: string;
  first_referring_domain?: string;
  first_landing_path?: string;
}

export interface AnalyticsEvents {
  signed_up: FirstTouch & { method: string };
  /** Tenancy is per account today: the personal workspace is created with the account. */
  workspace_created: { workspace_type: 'personal' };
  number_claimed: { country: string; number_type: string };
  leads_imported: { count: number; skipped: number; invalid: number };
  mic_tested: { result: 'granted' | 'denied' };
  dial_session_started: { mode: DialMode; lines: number };
  call_connected: { direction: 'inbound' | 'outbound'; mode?: DialMode };
  call_dispositioned: {
    disposition: string;
    source: 'dialer' | 'incoming' | 'recording';
    mode?: DialMode;
  };
  ai_summary_viewed: { surface: 'recording_detail' };
  crm_connected: { provider: string };
  checkout_started: {
    plan: string;
    cycle: BillingCycleProp;
    seats: number;
    flow: 'embedded' | 'redirect';
  };
  /** The app saw a paid plan start. `value` is the first payment in USD. */
  plan_bought: { plan: string; cycle: BillingCycleProp; seats: number; value: number; currency: 'USD'; transaction_id: string };
  top_up_started: { value: number; currency: 'USD' };
  plan_started: {
    plan: string;
    cycle: BillingCycleProp;
    seats: number;
    status: string;
    sandbox: boolean;
    source: 'server';
  };
  plan_cancelled: {
    plan: string;
    cycle: BillingCycleProp;
    seats: number;
    at_period_end: boolean;
    sandbox: boolean;
    source: 'server';
  };
}

export type AnalyticsEventName = keyof AnalyticsEvents;

/** Group type used for B2B (workspace-level) analytics. */
export const WORKSPACE_GROUP = 'workspace';
