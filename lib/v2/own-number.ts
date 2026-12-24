/** Calling from the phone number you already have, once a code proves it is yours. No network here. */
import type { SupabaseClient } from '@supabase/supabase-js';
import { parsePhoneNumberFromString } from 'libphonenumber-js';

/** The number as the voice service wants it, or null when it is not a real phone in a country. A number without + is read as US or Canada. */
export function ownNumberFrom(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > 32) return null;
  const phone = parsePhoneNumberFromString(input.trim(), 'US');
  return phone?.isValid() && phone.country ? phone.number : null;
}

export const codeFrom = (input: unknown): string | null => {
  const code = typeof input === 'string' ? input.replace(/[\s-]/g, '') : '';
  return /^[0-9A-Za-z]{4,10}$/.test(code) ? code : null;
};

/** The confirmed number of this account, if there is one. */
export async function verifiedOwnNumber(supabase: SupabaseClient, userId: string): Promise<string | null> {
  const { data, error } = await supabase.from('own_numbers').select('phone_number').eq('user_id', userId).eq('status', 'verified').maybeSingle();
  if (error) { console.warn('[own-number] lookup skipped:', error.message); return null; }
  return (data?.phone_number as string | undefined) ?? null;
}
