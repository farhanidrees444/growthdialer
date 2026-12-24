/**
 * Name, picture and ways to sign in of the person using the app, from their account.
 * Signing in with Google writes Google's name and picture over the account's every time,
 * so what someone chose here is kept apart and always wins. Pure, so it is tested.
 */
export interface AccountLike { email?: string | null; user_metadata?: Record<string, unknown> | null; app_metadata?: Record<string, unknown> | null; identities?: Array<{ provider?: string }> | null }

export const PICTURE_BUCKET = 'profile-pictures';
const word = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** The name they typed here, else the one of their Google account. Empty when there is none. */
export function ownName(user: AccountLike | null | undefined): string {
  const m = user?.user_metadata ?? {};
  return word(m.own_name) || word(m.full_name) || word(m.name);
}

/** Only pictures from our own storage or from Google are ever loaded, so nobody can put a tracking link in front of a team. */
export function safePicture(url: unknown, storage = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''): string | null {
  const text = word(url);
  if (!text) return null;
  try {
    const at = new URL(text);
    if (at.protocol !== 'https:') return null;
    if (/^lh\d\.googleusercontent\.com$/.test(at.hostname)) return at.href;
    return storage && at.origin === new URL(storage).origin && at.pathname.startsWith(`/storage/v1/object/public/${PICTURE_BUCKET}/`) ? at.href : null;
  } catch {
    return null;
  }
}

export function googlePicture(user: AccountLike | null | undefined): string | null {
  const m = user?.user_metadata ?? {}, url = safePicture(m.avatar_url) ?? safePicture(m.picture);
  return url && new URL(url).hostname.endsWith('googleusercontent.com') ? url : null;
}

/** Their own picture, else Google's. `own_picture` is empty when they took the picture away: then initials show. */
export function pictureOf(user: AccountLike | null | undefined): string | null {
  const own = user?.user_metadata?.own_picture;
  if (typeof own === 'string') return own === '' ? null : safePicture(own);
  return googlePicture(user);
}

/** How they can sign in. A password added later is noted by us: the account itself does not say so. */
export function waysIn(user: AccountLike | null | undefined): { google: boolean; password: boolean } {
  const all = new Set([...(user?.identities ?? []).map((i) => i.provider), ...(Array.isArray(user?.app_metadata?.providers) ? (user!.app_metadata!.providers as string[]) : [])]);
  return { google: all.has('google'), password: all.has('email') || user?.user_metadata?.password_set === true };
}

export const MIN_PASSWORD = 10;
/** What to tell someone when a password could not be saved. */
export function passwordProblem(code: string | undefined): string {
  switch (code) {
    case 'invalid_credentials': return 'Your current password is not right.';
    case 'same_password': return 'That is already your password. Choose another one.';
    case 'weak_password': return 'This password is easy to guess. Make it longer, or mix letters, numbers and signs.';
    case 'over_request_rate_limit': case 'over_email_send_rate_limit': return 'Too many tries. Wait a minute, then try again.';
    case 'otp_expired': case 'reauthentication_not_valid': return 'That code is not right or has expired. Ask for a new one.';
    default: return 'We could not save your password. Try again in a moment.';
  }
}
