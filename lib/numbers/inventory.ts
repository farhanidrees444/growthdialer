import {
  daysUntilBilling,
  isExpiringWithinDays,
  type NumberBillingFields,
} from '@/lib/numbers/billing-lifecycle';
import {
  averageComputedHealth,
  isConfirmedIssue,
  type NumberHealthAction,
  type NumberHealthTier,
  type PresentationTier,
} from '@/lib/numbers/health';

export type NumberFilter = 'all' | 'needs_check' | 'flagged' | 'expiring';

export type PurchasedNumberRecord = {
  id: string;
  phone_number: string;
  label: string | null;
  is_default: boolean;
  status: string;
  monthly_cost: number;
  billing_status: string | null;
  next_billing_date: string | null;
  stripe_subscription_id: string | null;
  spam_status: string | null;
  settings?: {
    recording_enabled: boolean;
    inbound_mode: string | null;
    inbound_forward_number: string | null;
    inbound_ring_seconds: number | null;
    cnam_presentation: string | null;
  };
  stats?: {
    total_calls: number;
    connected: number;
    connect_rate: number;
    last_used: string | null;
    /** Outbound calls today (UTC day) from this caller ID. */
    calls_today?: number;
    /** Safe daily outbound limit for this caller ID. */
    daily_cap?: number;
  };
  computed_health?: number | null;
  reputation_score?: number | null;
  health_label?: string;
  health_tier?: NumberHealthTier;
  presentation_label?: string;
  presentation_tier?: PresentationTier;
  needs_attention?: boolean;
  health_insight?: string;
  action_required?: NumberHealthAction;
  has_call_data?: boolean;
  has_reputation_check?: boolean;
  purchased_at?: string | null;
  days_remaining?: number | null;
  is_expired?: boolean;
  is_callable?: boolean;
  days_label?: string | null;
};

export { daysUntilBilling };

export function isExpiringSoon(num: PurchasedNumberRecord & NumberBillingFields): boolean {
  return isExpiringWithinDays(num, 7);
}

export function filterNumbers(numbers: PurchasedNumberRecord[], filter: NumberFilter): PurchasedNumberRecord[] {
  switch (filter) {
    case 'needs_check':
      return numbers.filter((n) => !n.has_reputation_check);
    case 'flagged':
      return numbers.filter(isConfirmedIssue);
    case 'expiring':
      return numbers.filter(isExpiringSoon);
    default:
      return numbers;
  }
}

export function portfolioStats(numbers: PurchasedNumberRecord[]) {
  const active = numbers.filter((n) => n.status !== 'released');
  const flagged = active.filter(isConfirmedIssue);
  const needsCheck = active.filter((n) => !n.has_reputation_check);
  const verified = active.filter((n) => n.has_reputation_check);
  return {
    count: active.length,
    needsCheck: needsCheck.length,
    flagged: flagged.length,
    expiring: active.filter(isExpiringSoon).length,
    verified: verified.length,
    avgHealth: averageComputedHealth(verified),
    scoredCount: verified.filter((n) => n.computed_health !== null && n.computed_health !== undefined).length,
  };
}
