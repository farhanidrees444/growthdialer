/**
 * TOTP (RFC 6238, SHA-1, 6 digits, 30 s) for the founder's authenticator app.
 * No local imports so it runs under `node --experimental-strip-types --test`.
 */
import { Secret, TOTP } from 'otpauth';

export const TOTP_ISSUER = 'GrowthDialer Console';
export const TOTP_PERIOD = 30;
export const TOTP_DIGITS = 6;
/** Accept the previous and next 30 s step for clock drift. */
export const TOTP_WINDOW = 1;

/** A new random 160-bit secret, base32. */
export function generateTotpSecret(): string {
  return new Secret({ size: 20 }).base32;
}

function totp(secretBase32: string, label = 'founder'): TOTP {
  return new TOTP({
    issuer: TOTP_ISSUER,
    label,
    algorithm: 'SHA1',
    digits: TOTP_DIGITS,
    period: TOTP_PERIOD,
    secret: Secret.fromBase32(secretBase32),
  });
}

/** otpauth:// URI for the QR code. */
export function totpUri(secretBase32: string, email: string): string {
  return totp(secretBase32, email).toString();
}

/** The code for a moment (tests and diagnostics only). */
export function totpAt(secretBase32: string, timestampMs: number): string {
  return totp(secretBase32).generate({ timestamp: timestampMs });
}

export function normalizeTotpCode(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const s = input.replace(/\s|-/g, '');
  return /^\d{6}$/.test(s) ? s : null;
}

/**
 * Verify a code. Returns the matched time step (use it to block replays:
 * reject any step <= the last accepted one), or null when it does not match.
 */
export function verifyTotp(
  secretBase32: string,
  code: unknown,
  nowMs: number,
  lastUsedStep: number | null = null,
  window = TOTP_WINDOW,
): number | null {
  const token = normalizeTotpCode(code);
  if (!token) return null;
  let delta: number | null;
  try {
    delta = totp(secretBase32).validate({ token, timestamp: nowMs, window });
  } catch {
    return null;
  }
  if (delta == null) return null;
  const step = Math.floor(nowMs / 1000 / TOTP_PERIOD) + delta;
  if (lastUsedStep != null && step <= lastUsedStep) return null;
  return step;
}
