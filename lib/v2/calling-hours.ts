/**
 * The hours in which people may be called, on their own clock. The law allows
 * 8 AM to 9 PM; a user can choose a shorter day, never a longer one. Kept with
 * the account (`calling_hours`), so it is the same on every device.
 */
export interface CallingHours { from: number; to: number }
export const LEGAL_HOURS: CallingHours = { from: 8, to: 21 };

export function readHours(meta: unknown): CallingHours {
  const raw = (meta && typeof meta === 'object' ? (meta as Record<string, unknown>).calling_hours : null) as Record<string, unknown> | null | undefined;
  const from = Number(raw?.from), to = Number(raw?.to);
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < LEGAL_HOURS.from || to > LEGAL_HOURS.to || to <= from) return LEGAL_HOURS;
  return { from, to };
}

export const hourText = (h: number) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
export const hoursText = (h: CallingHours) => `${hourText(h.from)} to ${hourText(h.to)}`;
