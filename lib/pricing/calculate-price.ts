/**
 * Retail price for a phone number shown to and charged to customers.
 *
 * Policy (set by the owner, Dec 2026): 20% over the voice provider's monthly
 * price, rounded to the cent. A US local number at $1.00/mo therefore lists
 * at $1.20/mo. NEVER show the provider/wholesale price in the UI.
 *
 * Examples: $1.00 → $1.20 · $2.00 → $2.40 · $5.00 → $6.00
 */
export const NUMBER_MARKUP = 1.2;

/** Provider price used when the provider does not return one (US local). */
export const DEFAULT_WHOLESALE_MONTHLY = 1.0;

export function calculateRetailPrice(wholesale: number): number {
  const base = Number.isFinite(wholesale) && wholesale > 0 ? wholesale : DEFAULT_WHOLESALE_MONTHLY;
  return Math.round(base * NUMBER_MARKUP * 100) / 100;
}
