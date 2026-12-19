/**
 * Cookie names and options. No server-only import: proxy.ts reads these too.
 * `__Host-` (Secure, path=/, no Domain) in production so the cookie can never
 * be set or read by another growthdialer.com subdomain.
 */
const prod = process.env.NODE_ENV === 'production';

export const SESSION_COOKIE = prod ? '__Host-gdc_session' : 'gdc_session';
export const SETUP_COOKIE = prod ? '__Host-gdc_setup' : 'gdc_setup';
export const PROOF_COOKIE = prod ? '__Host-gdc_proof' : 'gdc_proof';

export function cookieOptions(maxAgeS: number) {
  return {
    httpOnly: true,
    secure: prod,
    sameSite: 'strict' as const,
    path: '/',
    maxAge: maxAgeS,
  };
}

/** Paths reachable without a session. Everything else needs one. */
export const PUBLIC_PATHS = ['/', '/setup', '/setup/verify', '/setup/google', '/api/agents/tick', '/recover', '/reset', '/signed-out'];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.includes(pathname);
}
