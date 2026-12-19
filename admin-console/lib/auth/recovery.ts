/**
 * One-time recovery codes: 10 codes of 10 base32 characters (50 bits each),
 * shown once as XXXXX-XXXXX, stored only as HMAC-SHA256 hashes.
 * No local imports so it runs under `node --experimental-strip-types --test`.
 */
import { randomInt } from 'node:crypto';
import { hmacHex, safeEqual } from './secrets.ts';

export const RECOVERY_CODE_COUNT = 10;
/** Crockford-style alphabet without 0/O/1/I/L/U to avoid misreads. */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_LEN = 10;

export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  const out = new Set<string>();
  while (out.size < count) {
    let s = '';
    for (let i = 0; i < CODE_LEN; i++) s += ALPHABET[randomInt(ALPHABET.length)];
    out.add(`${s.slice(0, 5)}-${s.slice(5)}`);
  }
  return [...out];
}

/** Uppercase, drop spaces and dashes; null unless it has the right shape. */
export function normalizeRecoveryCode(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const s = input.toUpperCase().replace(/[\s-]/g, '');
  if (s.length !== CODE_LEN) return null;
  for (const c of s) if (!ALPHABET.includes(c)) return null;
  return s;
}

export function hashRecoveryCode(code: string, keyMaterial: string): string | null {
  const n = normalizeRecoveryCode(code);
  return n ? hmacHex(n, keyMaterial, 'recovery-code') : null;
}

export function hashRecoveryCodes(codes: readonly string[], keyMaterial: string): string[] {
  return codes.map((c) => {
    const h = hashRecoveryCode(c, keyMaterial);
    if (!h) throw new Error('Invalid recovery code shape');
    return h;
  });
}

/**
 * Check a code against the stored hashes. Every hash is compared (constant
 * time per hash) so timing does not reveal which slot matched. On a match,
 * `remaining` is the list without that hash (the code is spent).
 */
export function consumeRecoveryCode(
  input: unknown,
  hashes: readonly string[] | null | undefined,
  keyMaterial: string,
): { ok: true; remaining: string[] } | { ok: false } {
  const h = typeof input === 'string' ? hashRecoveryCode(input, keyMaterial) : null;
  const list = Array.isArray(hashes) ? hashes : [];
  let match = -1;
  for (let i = 0; i < list.length; i++) {
    if (safeEqual(h ?? '', list[i]) && h) match = i;
  }
  if (match < 0) return { ok: false };
  return { ok: true, remaining: list.filter((_, i) => i !== match) };
}
