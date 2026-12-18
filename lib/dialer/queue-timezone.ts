import { getAreaInfo } from '@/lib/utils/timezone';
import { isWithinCallingWindow } from '@/lib/compliance/dial-rules';
import type { DialerQueueConfig } from './queue-query';

/**
 * Matches queue column: unknown/international numbers are not blocked.
 * Delegates to the shared calling-window rule in lib/compliance/dial-rules.
 */
export function isLeadTimezoneSafeToCall(phone: string): boolean {
  const area = getAreaInfo(phone);
  return !area || isWithinCallingWindow(area.tz);
}

export function filterTimezoneSafeLeads<T extends { phone: string }>(leads: T[]): T[] {
  return leads.filter((lead) => isLeadTimezoneSafeToCall(lead.phone));
}

export function requiresTimezonePostFilter(config: DialerQueueConfig = {}): boolean {
  return config.filters?.tzSafe === true;
}
