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

export interface Cover { country: string | null; trial: boolean; usedSeconds: number; includedMinutes: number; balance: number }
/** Whether a call may start, and if not, what to tell the person. The plan pays first, then the balance; an empty balance pays for nothing. */
export function coverStop({ country, trial, usedSeconds, includedMinutes, balance }: Cover): string | null {
  const home = Boolean(country && HOME_COUNTRIES.includes(country));
  if (trial) return home ? null : 'Calls outside the US and Canada open when you choose a plan.';
  if (!country) return 'We do not know which country this number is in. Check it and try again.';
  if (home && usedSeconds < includedMinutes * 60) return null;
  if (balance > 0) return null;
  return home
    ? `Your ${includedMinutes.toLocaleString('en-US')} minutes for this month are used. Add funds to your calling balance to keep calling.`
    : 'Calls to this country are paid from your calling balance, and it is empty. Add funds in Plan and billing.';
}

export const monthStart = (now: Date): Date => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
