/**
 * Signed tokens (jose, HS256): the 12-hour session cookie, the 30-minute
 * single-use password-reset link and the 15-minute first-run setup state.
 * No local imports so it runs under `node --experimental-strip-types --test`.
 */
import { jwtVerify, SignJWT } from 'jose';

export const SESSION_TTL_S = 12 * 60 * 60;
export const RESET_TTL_S = 30 * 60;
export const SETUP_TTL_S = 15 * 60;
export const MIN_SESSION_SECRET_BYTES = 32;

const ISSUER = 'growthdialer-console';
const AUDIENCE = 'growthdialer-console';

/** setup = first-run state; totp = authenticator reset in progress. */
export type TokenPurpose = 'session' | 'reset' | 'setup' | 'totp' | 'proof';

export function secretKey(secret: string | undefined | null): Uint8Array {
  const bytes = new TextEncoder().encode(secret ?? '');
  if (bytes.length < MIN_SESSION_SECRET_BYTES) {
    throw new Error('ADMIN_SESSION_SECRET must be at least 32 bytes');
  }
  return bytes;
}

async function sign(
  purpose: TokenPurpose,
  claims: Record<string, unknown>,
  subject: string,
  ttlS: number,
  secret: string,
  nowMs: number,
): Promise<string> {
  const iat = Math.floor(nowMs / 1000);
  return new SignJWT({ ...claims, pur: purpose })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setSubject(subject)
    .setIssuedAt(iat)
    .setExpirationTime(iat + ttlS)
    .setJti(crypto.randomUUID())
    .sign(secretKey(secret));
}

async function verify(
  token: string | null | undefined,
  purpose: TokenPurpose,
  secret: string,
  nowMs: number,
): Promise<Record<string, unknown> | null> {
  if (!token || typeof token !== 'string' || token.length > 4096) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(secret), {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ['HS256'],
      currentDate: new Date(nowMs),
    });
    if (payload.pur !== purpose || typeof payload.sub !== 'string') return null;
    return payload as Record<string, unknown>;
  } catch {
    return null;
  }
}

export interface SessionClaims {
  email: string;
  /** Session version: changes when the password or authenticator changes. */
  sv: string;
  exp: number;
}

export function signSession(email: string, sv: string, secret: string, nowMs = Date.now()): Promise<string> {
  return sign('session', { sv }, email.toLowerCase(), SESSION_TTL_S, secret, nowMs);
}

export async function verifySession(token: string | null | undefined, secret: string, nowMs = Date.now()): Promise<SessionClaims | null> {
  const p = await verify(token, 'session', secret, nowMs);
  if (!p || typeof p.sv !== 'string' || typeof p.exp !== 'number') return null;
  return { email: String(p.sub), sv: p.sv, exp: p.exp };
}

/** `pv` binds the link to the current password hash, so it stops working once used. */
export function signResetToken(email: string, pv: string, secret: string, nowMs = Date.now()): Promise<string> {
  return sign('reset', { pv }, email.toLowerCase(), RESET_TTL_S, secret, nowMs);
}

export async function verifyResetToken(
  token: string | null | undefined,
  secret: string,
  nowMs = Date.now(),
): Promise<{ email: string; pv: string } | null> {
  const p = await verify(token, 'reset', secret, nowMs);
  if (!p || typeof p.pv !== 'string') return null;
  return { email: String(p.sub), pv: p.pv };
}

export interface SetupState {
  /** setup: bcrypt hash of the chosen password; totp: fingerprint of the current password hash. */
  ph: string;
  /** TOTP secret, AES-GCM encrypted. */
  ts: string;
}

export function signSetupState(
  email: string,
  state: SetupState,
  secret: string,
  nowMs = Date.now(),
  kind: 'setup' | 'totp' = 'setup',
): Promise<string> {
  return sign(kind, { ph: state.ph, ts: state.ts }, email.toLowerCase(), SETUP_TTL_S, secret, nowMs);
}

export async function verifySetupState(
  token: string | null | undefined,
  secret: string,
  nowMs = Date.now(),
  kind: 'setup' | 'totp' = 'setup',
): Promise<(SetupState & { email: string }) | null> {
  const p = await verify(token, kind, secret, nowMs);
  if (!p || typeof p.ph !== 'string' || typeof p.ts !== 'string') return null;
  return { email: String(p.sub), ph: p.ph, ts: p.ts };
}

/** Proof that the founder opened the setup link sent to ADMIN_EMAIL (15 minutes). */
export function signEmailProof(email: string, secret: string, nowMs = Date.now()): Promise<string> {
  return sign('proof', {}, email.toLowerCase(), SETUP_TTL_S, secret, nowMs);
}

export async function verifyEmailProof(token: string | null | undefined, secret: string, nowMs = Date.now()): Promise<string | null> {
  const p = await verify(token, 'proof', secret, nowMs);
  return p ? String(p.sub) : null;
}
