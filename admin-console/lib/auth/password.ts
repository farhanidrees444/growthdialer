/**
 * Founder password policy and hashing (bcrypt, cost 12).
 * No local imports so it runs under `node --experimental-strip-types --test`.
 */
import bcrypt from 'bcryptjs';

export const PASSWORD_MIN_LENGTH = 12;
/** bcrypt only reads the first 72 bytes; longer passwords are refused instead of silently truncated. */
export const PASSWORD_MAX_BYTES = 72;
export const BCRYPT_COST = 12;

export type PasswordProblem = 'too_short' | 'too_long' | 'too_simple' | 'contains_email' | 'repetitive';

export const PASSWORD_PROBLEM_TEXT: Record<PasswordProblem, string> = {
  too_short: `Use at least ${PASSWORD_MIN_LENGTH} characters.`,
  too_long: `Use at most ${PASSWORD_MAX_BYTES} bytes (bcrypt limit).`,
  too_simple: 'Mix at least three of: lowercase, uppercase, digits, symbols.',
  contains_email: 'Do not include your email name in the password.',
  repetitive: 'Too repetitive; use more distinct characters.',
};

/** Problems with a candidate password; empty array = acceptable. */
export function passwordProblems(password: string, email?: string | null): PasswordProblem[] {
  const out: PasswordProblem[] = [];
  if (typeof password !== 'string') return ['too_short'];
  if ([...password].length < PASSWORD_MIN_LENGTH) out.push('too_short');
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) out.push('too_long');
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  if (classes < 3) out.push('too_simple');
  const local = email?.split('@')[0]?.toLowerCase();
  if (local && local.length >= 4 && password.toLowerCase().includes(local)) out.push('contains_email');
  if (new Set(password).size < 6) out.push('repetitive');
  return out;
}

export function hashPassword(password: string, cost = BCRYPT_COST): Promise<string> {
  return bcrypt.hash(password, cost);
}

/** Constant-time bcrypt comparison; false on any malformed input. */
export async function verifyPassword(password: string, hash: string | null | undefined): Promise<boolean> {
  if (typeof password !== 'string' || !hash) return false;
  try {
    return await bcrypt.compare(password, hash);
  } catch {
    return false;
  }
}

let dummyHash: Promise<string> | null = null;

/**
 * Spend the same bcrypt time when there is no credentials row or the email is
 * wrong, so response timing does not reveal which check failed.
 */
export async function burnPasswordCheck(password: string): Promise<false> {
  dummyHash ??= hashPassword(crypto.randomUUID());
  await verifyPassword(typeof password === 'string' ? password : '', await dummyHash);
  return false;
}
