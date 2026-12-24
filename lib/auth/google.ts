/** Signing in with Google through our own address, so Google's page names us. No network here. */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const GOOGLE_COOKIE = 'gd_google';
export const googleClientId = (): string | null => { const id = process.env.GOOGLE_CLIENT_ID?.trim(); return id && /^[\w-]+\.apps\.googleusercontent\.com$/.test(id) ? id : null; };

export interface Started { state: string; nonce: string; next: string }
export const startGoogle = (next: string): Started => ({ state: randomBytes(24).toString('base64url'), nonce: randomBytes(24).toString('base64url'), next });

/** Google gets the fingerprint of the nonce; the nonce itself stays in this browser's cookie. */
export function googleUrl(clientId: string, origin: string, s: Started): string {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  for (const [k, v] of Object.entries({
    client_id: clientId, redirect_uri: `${origin}/auth/google`, response_type: 'id_token', response_mode: 'form_post', scope: 'openid email profile',
    state: s.state, nonce: createHash('sha256').update(s.nonce).digest('hex'), prompt: 'select_account',
  })) url.searchParams.set(k, v);
  return url.toString();
}

/** What this browser started, when the answer belongs to it. */
export function finishGoogle(cookie: string | undefined, state: unknown): Started | null {
  try {
    const s = JSON.parse(cookie ?? '') as Started;
    if (typeof state !== 'string' || typeof s.state !== 'string' || typeof s.nonce !== 'string' || typeof s.next !== 'string') return null;
    const a = Buffer.from(state), b = Buffer.from(s.state);
    return s.state.length >= 20 && a.length === b.length && timingSafeEqual(a, b) ? s : null;
  } catch { return null; }
}
