/** Links in our own emails open our own app, which checks the one-time key. */
import type { NextRequest } from 'next/server';

export type LinkKind = 'signup' | 'recovery';
export const confirmLink = (origin: string, key: string, kind: LinkKind, next: string): string => {
  const url = new URL('/auth/confirm', origin);
  url.searchParams.set('key', key); url.searchParams.set('kind', kind); url.searchParams.set('next', next);
  return url.toString();
};
export const emailFrom = (value: unknown): string | null => {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return email.length <= 254 && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email) ? email : null;
};
/** Only our own pages may ask. */
export const sameOrigin = (request: NextRequest): boolean => request.headers.get('origin') === request.nextUrl.origin;
