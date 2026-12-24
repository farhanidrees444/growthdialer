/** The prepaid calling balance: what a call costs the user, and what the plan already covers. No network here. */

/** Calls to these countries are part of every plan, up to the plan's minutes each month. */
export const HOME_COUNTRIES = ['US', 'CA'];
/** On top of what the call cost us. */
export const MARGIN = 0.2;
export const MIN_TOP_UP = 10;

const round4 = (n: number) => Math.round(n * 1e4) / 1e4;
export const withMargin = (cost: number): number => (cost > 0 ? round4(cost * (1 + MARGIN)) : 0);

export interface LegUse { cost: number; country: string | null; usedSeconds: number; includedMinutes: number }
/**
 * What one leg of a call takes from the balance.
 * Home countries are free until the month's minutes are used; everything else pays cost plus margin.
 * A leg whose country is unknown is never charged: we would rather lose cents than bill a guess.
 */
export function chargeFor({ cost, country, usedSeconds, includedMinutes }: LegUse): number {
  if (!country) return 0;
  const included = HOME_COUNTRIES.includes(country) && usedSeconds < includedMinutes * 60;
  return included ? 0 : withMargin(cost);
}

export const monthStart = (now: Date): Date => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
