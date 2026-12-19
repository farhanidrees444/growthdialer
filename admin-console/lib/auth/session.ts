import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { env } from '@/lib/env';
import { readAuthRow, type AuthRow } from '@/lib/auth/store';
import { cookieOptions, SESSION_COOKIE } from '@/lib/auth/cookies';
import { fingerprint, safeEqual } from '@/lib/auth/secrets';
import { SESSION_TTL_S, signSession, verifySession } from '@/lib/auth/tokens';

/** Session version: changes when the password or the authenticator changes, which signs out old sessions. */
export function sessionVersion(row: Pick<AuthRow, 'password_hash' | 'totp_secret'>): string {
  return fingerprint(row.password_hash, row.totp_secret);
}

export interface ConsoleSession {
  email: string;
  expiresAt: number;
}

/**
 * Full session check, once per request: signed cookie, the one allowed email,
 * and the session version against the credentials row.
 */
export const getSession = cache(async (): Promise<ConsoleSession | null> => {
  // Read the cookie first: it also marks the render as per-request.
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const secret = env.sessionSecret();
  if (!secret) return null;
  const claims = await verifySession(token, secret);
  if (!claims || !safeEqual(claims.email, env.adminEmail())) return null;
  const res = await readAuthRow();
  if (!res.ok || !res.row) return null;
  if (!safeEqual(res.row.email.toLowerCase(), claims.email)) return null;
  if (!safeEqual(sessionVersion(res.row), claims.sv)) return null;
  return { email: claims.email, expiresAt: claims.exp * 1000 };
});

/** For pages and layouts: the session, or a redirect to the sign-in page. */
export async function requireSession(): Promise<ConsoleSession> {
  const s = await getSession();
  if (!s) redirect('/signed-out');
  return s;
}

/** Set the 12-hour session cookie (server actions and route handlers only). */
export async function startSession(row: Pick<AuthRow, 'email' | 'password_hash' | 'totp_secret'>): Promise<void> {
  const secret = env.sessionSecret();
  if (!secret) throw new Error('Session secret missing');
  const token = await signSession(row.email, sessionVersion(row), secret);
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions(SESSION_TTL_S));
}

export async function endSession(): Promise<void> {
  // Overwrite with the same attributes so __Host- cookies are actually cleared.
  (await cookies()).set(SESSION_COOKIE, '', cookieOptions(0));
}
