'use server';

/**
 * Founder sign-in, first-run setup and recovery. Every action re-reads the
 * credentials row, counts failures toward the shared 15-minute lockout, and
 * answers with generic messages that never say which factor was wrong.
 * Nothing secret is logged or returned, except the new TOTP secret and the
 * recovery codes, which are shown exactly once to the person completing setup.
 */
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import QRCode from 'qrcode';
import { authConfigProblems, env } from '@/lib/env';
import { insertAuthRow, lockStateOf, readAuthRow, updateAuthRow, type AuthRow } from '@/lib/auth/store';
import { endSession, getSession, startSession } from '@/lib/auth/session';
import { cookieOptions, PROOF_COOKIE, SETUP_COOKIE } from '@/lib/auth/cookies';
import {
  burnPasswordCheck,
  hashPassword,
  passwordProblems,
  PASSWORD_PROBLEM_TEXT,
  verifyPassword,
} from '@/lib/auth/password';
import { generateTotpSecret, totpUri, verifyTotp } from '@/lib/auth/totp';
import { consumeRecoveryCode, generateRecoveryCodes, hashRecoveryCodes } from '@/lib/auth/recovery';
import { decryptString, encryptString, fingerprint, safeEqual } from '@/lib/auth/secrets';
import { attemptsLeft, isLocked, lockMinutesLeft, registerFailure, registerSuccess } from '@/lib/auth/lockout';
import {
  RESET_TTL_S,
  SETUP_TTL_S,
  signResetToken,
  signEmailProof,
  signSetupState,
  verifyEmailProof,
  verifyResetToken,
  verifySetupState,
} from '@/lib/auth/tokens';

export interface AuthFormState {
  error?: string;
  notice?: string;
  /** Multi-step forms: which step to render next. */
  step?: 'scan' | 'codes' | 'done';
  qr?: string;
  /** Manual-entry TOTP secret, shown once during setup / authenticator reset. */
  manualSecret?: string;
  codes?: string[];
}

const RESET_EMAIL_THROTTLE_MS = 5 * 60_000;
const GENERIC = 'Those details did not match.';

function str(fd: FormData, key: string, max = 512): string {
  const v = fd.get(key);
  return typeof v === 'string' ? v.slice(0, max) : '';
}

function configError(): AuthFormState | null {
  const missing = authConfigProblems();
  return missing.length ? { error: `Console is not configured. Missing env: ${missing.join(', ')}.` } : null;
}

function lockedMessage(row: AuthRow, now: number): string {
  const mins = lockMinutesLeft(lockStateOf(row), now);
  return `Too many attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`;
}

/** Load the row, or an error state for missing setup / lock. */
async function loadForAttempt(now: number): Promise<{ row: AuthRow } | { state: AuthFormState }> {
  const cfg = configError();
  if (cfg) return { state: cfg };
  const res = await readAuthRow();
  if (!res.ok) {
    return {
      state: {
        error:
          res.reason === 'missing_table'
            ? 'Credentials table is missing. Run migration 20261219230000_admin_console_auth.sql.'
            : 'Could not reach the database. Try again.',
      },
    };
  }
  if (!res.row) return { state: { error: 'The console has not been set up yet. Open /setup with your setup token.' } };
  if (isLocked(lockStateOf(res.row), now)) return { state: { error: lockedMessage(res.row, now) } };
  return { row: res.row };
}

async function fail(row: AuthRow, now: number, message = GENERIC): Promise<AuthFormState> {
  const next = registerFailure(lockStateOf(row), now);
  await updateAuthRow({
    failed_attempts: next.failedAttempts,
    locked_until: next.lockedUntil ? new Date(next.lockedUntil).toISOString() : null,
  });
  if (next.lockedNow) return { error: `Too many attempts. Locked for 15 minutes.` };
  const left = attemptsLeft(next, now);
  return { error: `${message} ${left} attempt${left === 1 ? '' : 's'} left before a 15-minute lock.` };
}

function emailMatches(input: string, row: AuthRow): boolean {
  const e = input.trim().toLowerCase();
  // Both compared, no short-circuit, so timing does not tell which failed.
  const a = safeEqual(e, env.adminEmail());
  const b = safeEqual(e, row.email.toLowerCase());
  return a && b;
}

function totpSecretOf(row: AuthRow): string | null {
  try {
    return decryptString(row.totp_secret, env.encryptionKey()!);
  } catch {
    console.error('[CONSOLE] TOTP secret could not be decrypted (ADMIN_ENCRYPTION_KEY changed?)');
    return null;
  }
}

function policyError(password: string, confirm: string): string | null {
  if (password !== confirm) return 'The two passwords do not match.';
  const problems = passwordProblems(password, env.adminEmail());
  return problems.length ? problems.map((p) => PASSWORD_PROBLEM_TEXT[p]).join(' ') : null;
}

// ─── Sign in / out ─────────────────────────────────────────────────────

export async function signIn(_prev: AuthFormState, fd: FormData): Promise<AuthFormState> {
  const now = Date.now();
  const email = str(fd, 'email', 320);
  const password = str(fd, 'password', 256);
  const code = str(fd, 'code', 16);
  const loaded = await loadForAttempt(now);
  if ('state' in loaded) {
    await burnPasswordCheck(password);
    return loaded.state;
  }
  const { row } = loaded;
  const emailOk = emailMatches(email, row);
  const passwordOk = await verifyPassword(password, row.password_hash);
  const secret = totpSecretOf(row);
  const step = secret ? verifyTotp(secret, code, now, row.totp_last_step) : null;
  if (!emailOk || !passwordOk || step == null) return fail(row, now, 'Email, password or code is wrong.');

  await updateAuthRow({ ...toRowLock(registerSuccess()), totp_last_step: step });
  await startSession(row);
  redirect('/overview');
}

export async function signOut(): Promise<void> {
  await endSession();
  redirect('/');
}

function toRowLock(s: { failedAttempts: number; lockedUntil: number | null }) {
  return { failed_attempts: s.failedAttempts, locked_until: s.lockedUntil ? new Date(s.lockedUntil).toISOString() : null };
}

// ─── First-run setup ───────────────────────────────────────────────────

/** Whether /setup may be shown at all: config present and no credentials row yet. */
export async function setupAvailability(): Promise<'open' | 'closed' | 'not_configured' | 'missing_table' | 'db_error'> {
  if (authConfigProblems().length) return 'not_configured';
  const res = await readAuthRow();
  if (!res.ok) return res.reason === 'missing_table' ? 'missing_table' : 'db_error';
  return res.row ? 'closed' : 'open';
}

/** True when this browser holds a fresh proof that the founder opened the emailed setup link. */
export async function hasSetupEmailProof(): Promise<boolean> {
  const secret = env.sessionSecret();
  if (!secret) return false;
  const email = await verifyEmailProof((await cookies()).get(PROOF_COOKIE)?.value, secret);
  return email != null && safeEqual(email, env.adminEmail());
}

/** Step 0: email a one-time sign-in link to ADMIN_EMAIL through the product's auth service. */
export async function sendSetupEmail(): Promise<AuthFormState> {
  if ((await setupAvailability()) !== 'open') return { error: 'Setup is closed.' };
  const url = env.supabaseUrl();
  const key = env.supabaseServiceKey();
  if (!url || !key) return { error: 'Console is not configured.' };
  const redirectTo = `${env.consoleUrl()}/setup/verify`;
  try {
    const res = await fetch(`${url.replace(/\/+$/, '')}/auth/v1/otp?redirect_to=${encodeURIComponent(redirectTo)}`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: env.adminEmail(), create_user: false }),
      cache: 'no-store',
    });
    if (res.status === 429) return { error: 'Email limit reached for now. Use Continue with Google instead, or try the email again in an hour.' };
    if (!res.ok) {
      console.error('[CONSOLE] setup email failed', res.status);
      return { error: 'Could not send the link. The console email needs an account on app.growthdialer.com.' };
    }
  } catch {
    return { error: 'Could not send the link. Try again.' };
  }
  return { notice: `Link sent to ${maskEmail(env.adminEmail())}. Open it on this device within 15 minutes.` };
}

function maskEmail(e: string): string {
  const [u, d] = e.split('@');
  return `${u.slice(0, 2)}${'•'.repeat(Math.max(1, u.length - 2))}@${d}`;
}

/** Step 0b: the link lands on /setup/verify with an access token; check whose it is. */
export async function acceptSetupEmail(accessToken: string): Promise<{ ok: boolean }> {
  if (typeof accessToken !== 'string' || accessToken.length < 20 || accessToken.length > 8192) return { ok: false };
  if ((await setupAvailability()) !== 'open') return { ok: false };
  const url = env.supabaseUrl()?.replace(/\/+$/, '');
  const key = env.supabaseServiceKey();
  const secret = env.sessionSecret();
  if (!url || !key || !secret) return { ok: false };
  let email: string | null = null;
  try {
    const res = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: key, Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });
    if (res.ok) {
      const user = (await res.json()) as { email?: unknown };
      email = typeof user.email === 'string' ? user.email.toLowerCase() : null;
    }
    // The product session from this link is not needed; end it.
    await fetch(`${url}/auth/v1/logout`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }).catch(() => undefined);
  } catch {
    return { ok: false };
  }
  if (!email || !safeEqual(email, env.adminEmail())) return { ok: false };
  (await cookies()).set(PROOF_COOKIE, await signEmailProof(email, secret), cookieOptions(SETUP_TTL_S));
  return { ok: true };
}

export async function setupStart(_prev: AuthFormState, fd: FormData): Promise<AuthFormState> {
  const token = str(fd, 'token', 512);
  const password = str(fd, 'password', 256);
  const confirm = str(fd, 'confirm', 256);
  const avail = await setupAvailability();
  if (avail !== 'open') return { error: 'Setup is closed.' };
  const tokenOk = Boolean(env.setupToken()) && token.trim().length > 0 && safeEqual(token.trim(), env.setupToken()!);
  if (!tokenOk && !(await hasSetupEmailProof())) {
    await burnPasswordCheck(password);
    return { error: 'Open the setup link from your email first (or enter the setup token).' };
  }
  const bad = policyError(password, confirm);
  if (bad) return { error: bad };

  const email = env.adminEmail();
  const secret = generateTotpSecret();
  const state = await signSetupState(
    email,
    { ph: await hashPassword(password), ts: encryptString(secret, env.encryptionKey()!) },
    env.sessionSecret()!,
  );
  (await cookies()).set(SETUP_COOKIE, state, cookieOptions(SETUP_TTL_S));
  return {
    step: 'scan',
    qr: await QRCode.toDataURL(totpUri(secret, email), { margin: 1, width: 232 }),
    manualSecret: secret,
  };
}

export async function setupConfirm(prev: AuthFormState, fd: FormData): Promise<AuthFormState> {
  const now = Date.now();
  const code = str(fd, 'code', 16);
  if ((await setupAvailability()) !== 'open') return { error: 'Setup is closed.' };
  const jar = await cookies();
  const state = await verifySetupState(jar.get(SETUP_COOKIE)?.value, env.sessionSecret()!, now);
  if (!state || !safeEqual(state.email, env.adminEmail())) {
    return { error: 'Setup expired (15 minutes). Start again.' };
  }
  let secret: string;
  try {
    secret = decryptString(state.ts, env.encryptionKey()!);
  } catch {
    return { error: 'Setup expired. Start again.' };
  }
  const step = verifyTotp(secret, code, now);
  if (step == null) return { ...prev, error: 'That code did not match. Check the time on your phone and try the next code.' };

  const codes = generateRecoveryCodes();
  const row = {
    email: state.email,
    password_hash: state.ph,
    totp_secret: state.ts,
    recovery_code_hashes: hashRecoveryCodes(codes, env.encryptionKey()!),
    failed_attempts: 0,
    totp_last_step: step,
  };
  const inserted = await insertAuthRow(row);
  if (inserted === 'exists') return { error: 'Setup is closed.' };
  if (inserted === 'error') return { ...prev, error: 'Could not save. Try again.' };
  jar.set(SETUP_COOKIE, '', cookieOptions(0));
  jar.set(PROOF_COOKIE, '', cookieOptions(0));
  await startSession(row);
  return { step: 'codes', codes };
}

// ─── Recovery ──────────────────────────────────────────────────────────

/** (a) Recovery code + authenticator code → new password. */
export async function recoverPassword(_prev: AuthFormState, fd: FormData): Promise<AuthFormState> {
  const now = Date.now();
  const email = str(fd, 'email', 320);
  const recovery = str(fd, 'recovery', 64);
  const code = str(fd, 'code', 16);
  const password = str(fd, 'password', 256);
  const confirm = str(fd, 'confirm', 256);
  const bad = policyError(password, confirm);
  if (bad) return { error: bad };

  const loaded = await loadForAttempt(now);
  if ('state' in loaded) return loaded.state;
  const { row } = loaded;
  const emailOk = emailMatches(email, row);
  const spent = consumeRecoveryCode(recovery, row.recovery_code_hashes, env.encryptionKey()!);
  const secret = totpSecretOf(row);
  const step = secret ? verifyTotp(secret, code, now, row.totp_last_step) : null;
  if (!emailOk || !spent.ok || step == null) return fail(row, now, 'Email, recovery code or authenticator code is wrong.');

  const password_hash = await hashPassword(password);
  const ok = await updateAuthRow({
    password_hash,
    recovery_code_hashes: spent.remaining,
    totp_last_step: step,
    ...toRowLock(registerSuccess()),
  });
  if (!ok) return { error: 'Could not save. Try again.' };
  await startSession({ ...row, password_hash });
  redirect(`/security?notice=password-reset&left=${spent.remaining.length}`);
}

/** Lost authenticator, step 1: password + recovery code → a new secret to scan. */
export async function resetAuthenticatorStart(_prev: AuthFormState, fd: FormData): Promise<AuthFormState> {
  const now = Date.now();
  const email = str(fd, 'email', 320);
  const password = str(fd, 'password', 256);
  const recovery = str(fd, 'recovery', 64);
  const loaded = await loadForAttempt(now);
  if ('state' in loaded) {
    await burnPasswordCheck(password);
    return loaded.state;
  }
  const { row } = loaded;
  const emailOk = emailMatches(email, row);
  const passwordOk = await verifyPassword(password, row.password_hash);
  const spent = consumeRecoveryCode(recovery, row.recovery_code_hashes, env.encryptionKey()!);
  if (!emailOk || !passwordOk || !spent.ok) return fail(row, now, 'Email, password or recovery code is wrong.');

  // The recovery code is spent now, so it cannot be replayed even if this flow is abandoned.
  await updateAuthRow({ recovery_code_hashes: spent.remaining, ...toRowLock(registerSuccess()) });
  const secret = generateTotpSecret();
  const state = await signSetupState(
    row.email,
    { ph: fingerprint(row.password_hash), ts: encryptString(secret, env.encryptionKey()!) },
    env.sessionSecret()!,
    now,
    'totp',
  );
  (await cookies()).set(SETUP_COOKIE, state, cookieOptions(SETUP_TTL_S));
  return {
    step: 'scan',
    qr: await QRCode.toDataURL(totpUri(secret, row.email), { margin: 1, width: 232 }),
    manualSecret: secret,
    notice: `Recovery code used. ${spent.remaining.length} left.`,
  };
}

/** Lost authenticator, step 2: confirm a code from the new secret. */
export async function resetAuthenticatorConfirm(prev: AuthFormState, fd: FormData): Promise<AuthFormState> {
  const now = Date.now();
  const code = str(fd, 'code', 16);
  const loaded = await loadForAttempt(now);
  if ('state' in loaded) return loaded.state;
  const { row } = loaded;
  const jar = await cookies();
  const state = await verifySetupState(jar.get(SETUP_COOKIE)?.value, env.sessionSecret()!, now, 'totp');
  if (!state || !safeEqual(state.ph, fingerprint(row.password_hash)) || !safeEqual(state.email, row.email.toLowerCase())) {
    return { error: 'This reset expired (15 minutes). Start again with another recovery code.' };
  }
  let secret: string;
  try {
    secret = decryptString(state.ts, env.encryptionKey()!);
  } catch {
    return { error: 'This reset expired. Start again.' };
  }
  const step = verifyTotp(secret, code, now);
  if (step == null) return { ...prev, error: 'That code did not match. Try the next code.' };
  const ok = await updateAuthRow({ totp_secret: state.ts, totp_last_step: step, ...toRowLock(registerSuccess()) });
  if (!ok) return { ...prev, error: 'Could not save. Try again.' };
  jar.set(SETUP_COOKIE, '', cookieOptions(0));
  await startSession({ ...row, totp_secret: state.ts });
  return { step: 'done', notice: 'Authenticator replaced. Old codes no longer work.' };
}

/** (b) Email a 30-minute, single-use reset link to ADMIN_EMAIL (only when RESEND_API_KEY is set). */
export async function requestResetEmail(_prev: AuthFormState, fd: FormData): Promise<AuthFormState> {
  const now = Date.now();
  const generic: AuthFormState = {
    notice: 'If that is the console email, a reset link is on its way. It works once, for 30 minutes.',
  };
  const key = env.resendKey();
  if (!key) return { error: 'Email reset is not configured. Use a recovery code instead.' };
  const email = str(fd, 'email', 320);
  const res = await readAuthRow();
  if (!res.ok || !res.row) return generic;
  const row = res.row;
  if (!emailMatches(email, row)) return generic;
  const last = row.reset_sent_at ? Date.parse(row.reset_sent_at) : NaN;
  if (Number.isFinite(last) && now - last < RESET_EMAIL_THROTTLE_MS) return generic;
  await updateAuthRow({ reset_sent_at: new Date(now).toISOString() });

  const token = await signResetToken(row.email, fingerprint(row.password_hash), env.sessionSecret()!, now);
  // The link host comes from env, never from the request Host header.
  const link = `${env.consoleUrl()}/reset?token=${encodeURIComponent(token)}`;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: env.emailFrom(),
        to: [env.adminEmail()],
        subject: 'Reset your GrowthDialer Console password',
        text: [
          'Someone (hopefully you) asked to reset the Founder Console password.',
          '',
          `Reset link (works once, expires in ${RESET_TTL_S / 60} minutes):`,
          link,
          '',
          'You will still need your authenticator code to sign in afterwards.',
          'If this was not you, ignore this email.',
        ].join('\n'),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) console.error('[CONSOLE] reset email failed with status', r.status);
  } catch (err) {
    console.error('[CONSOLE] reset email threw:', err instanceof Error ? err.name : 'unknown');
  }
  return generic;
}

/** Set a new password from an emailed link. The link dies once the password changes. */
export async function resetWithToken(_prev: AuthFormState, fd: FormData): Promise<AuthFormState> {
  const now = Date.now();
  const token = str(fd, 'token', 4096);
  const password = str(fd, 'password', 256);
  const confirm = str(fd, 'confirm', 256);
  const cfg = configError();
  if (cfg) return cfg;
  const claims = await verifyResetToken(token, env.sessionSecret()!, now);
  const res = await readAuthRow();
  const row = res.ok ? res.row : null;
  if (
    !claims ||
    !row ||
    !safeEqual(claims.email, row.email.toLowerCase()) ||
    !safeEqual(claims.email, env.adminEmail()) ||
    !safeEqual(claims.pv, fingerprint(row.password_hash))
  ) {
    return { error: 'This link is invalid, expired or already used. Request a new one.' };
  }
  const bad = policyError(password, confirm);
  if (bad) return { error: bad };
  const ok = await updateAuthRow({ password_hash: await hashPassword(password), ...toRowLock(registerSuccess()) });
  if (!ok) return { error: 'Could not save. Try again.' };
  return { step: 'done', notice: 'Password changed. Sign in with it and your authenticator code.' };
}

// ─── Signed-in security actions ────────────────────────────────────────

export async function changePassword(_prev: AuthFormState, fd: FormData): Promise<AuthFormState> {
  const now = Date.now();
  if (!(await getSession())) return { error: 'Signed out. Sign in again.' };
  const current = str(fd, 'current', 256);
  const code = str(fd, 'code', 16);
  const password = str(fd, 'password', 256);
  const confirm = str(fd, 'confirm', 256);
  const bad = policyError(password, confirm);
  if (bad) return { error: bad };
  const loaded = await loadForAttempt(now);
  if ('state' in loaded) return loaded.state;
  const { row } = loaded;
  const pwOk = await verifyPassword(current, row.password_hash);
  const secret = totpSecretOf(row);
  const step = secret ? verifyTotp(secret, code, now, row.totp_last_step) : null;
  if (!pwOk || step == null) return fail(row, now, 'Current password or code is wrong.');
  const password_hash = await hashPassword(password);
  const ok = await updateAuthRow({ password_hash, totp_last_step: step, ...toRowLock(registerSuccess()) });
  if (!ok) return { error: 'Could not save. Try again.' };
  // New session version: every other session is now signed out.
  await startSession({ ...row, password_hash });
  return { notice: 'Password changed. Other sessions were signed out.' };
}

export async function regenerateRecoveryCodes(_prev: AuthFormState, fd: FormData): Promise<AuthFormState> {
  const now = Date.now();
  if (!(await getSession())) return { error: 'Signed out. Sign in again.' };
  const code = str(fd, 'code', 16);
  const loaded = await loadForAttempt(now);
  if ('state' in loaded) return loaded.state;
  const { row } = loaded;
  const secret = totpSecretOf(row);
  const step = secret ? verifyTotp(secret, code, now, row.totp_last_step) : null;
  if (step == null) return fail(row, now, 'Code is wrong.');
  const codes = generateRecoveryCodes();
  const ok = await updateAuthRow({
    recovery_code_hashes: hashRecoveryCodes(codes, env.encryptionKey()!),
    totp_last_step: step,
    ...toRowLock(registerSuccess()),
  });
  if (!ok) return { error: 'Could not save. Try again.' };
  return { step: 'codes', codes, notice: 'New codes saved. The old ones no longer work.' };
}
