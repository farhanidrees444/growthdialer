/**
 * Lockout maths: 5 failed attempts lock every sign-in and recovery form for 15 minutes.
 * Pure (no imports) so it is unit tested.
 */

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_MS = 15 * 60_000;

export interface LockState {
  failedAttempts: number;
  /** Epoch ms, or null. */
  lockedUntil: number | null;
}

export function isLocked(state: LockState, now: number): boolean {
  return state.lockedUntil != null && state.lockedUntil > now;
}

/** Minutes left on a lock, rounded up (0 when not locked). */
export function lockMinutesLeft(state: LockState, now: number): number {
  return isLocked(state, now) ? Math.ceil((state.lockedUntil! - now) / 60_000) : 0;
}

/**
 * State after one more failure. An expired lock starts a fresh count. The
 * fifth failure sets the lock and resets the counter for the next round.
 */
export function registerFailure(state: LockState, now: number): LockState & { lockedNow: boolean } {
  if (isLocked(state, now)) return { ...state, lockedNow: false };
  const expired = state.lockedUntil != null && state.lockedUntil <= now;
  const attempts = (expired ? 0 : Math.max(0, state.failedAttempts)) + 1;
  if (attempts >= MAX_FAILED_ATTEMPTS) return { failedAttempts: 0, lockedUntil: now + LOCKOUT_MS, lockedNow: true };
  return { failedAttempts: attempts, lockedUntil: null, lockedNow: false };
}

export function registerSuccess(): LockState {
  return { failedAttempts: 0, lockedUntil: null };
}

/** Attempts left before the lock (for the error message). */
export function attemptsLeft(state: LockState, now: number): number {
  if (isLocked(state, now)) return 0;
  const expired = state.lockedUntil != null && state.lockedUntil <= now;
  return MAX_FAILED_ATTEMPTS - (expired ? 0 : state.failedAttempts);
}
