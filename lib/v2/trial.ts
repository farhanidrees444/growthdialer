/** The free trial a new account gets: a week and a set of minutes, no card. Pure, no network. */

export const TRIAL_DAYS = 7;
export const TRIAL_MINUTES = 50;
export interface Trial {
  endsAt: string;
  daysLeft: number;
  usedMinutes: number;
  minutes: number;
  /** The trial can no longer place calls. */
  over: boolean;
  why: 'days' | 'minutes' | null;
  /** This account had a paid plan before, so it is a plan that ended, not a trial. */
  lapsed: boolean;
}

export function trialOf(createdAt: string | null | undefined, usedSeconds: number, now = Date.now(), lapsed = false): Trial {
  const start = createdAt ? Date.parse(createdAt) : NaN;
  const end = (Number.isFinite(start) ? start : now) + TRIAL_DAYS * 86_400_000;
  const usedMinutes = Math.ceil(Math.max(0, usedSeconds) / 60);
  const why = lapsed || now >= end ? 'days' : usedMinutes >= TRIAL_MINUTES ? 'minutes' : null;
  return { endsAt: new Date(end).toISOString(), daysLeft: Math.max(0, Math.ceil((end - now) / 86_400_000)), usedMinutes: Math.min(usedMinutes, TRIAL_MINUTES), minutes: TRIAL_MINUTES, over: why !== null, why, lapsed };
}

/** What to tell someone whose trial cannot place this call. */
export function trialStop(trial: Trial): string {
  if (trial.lapsed) return 'Your plan has ended. Choose a plan to keep calling.';
  return trial.why === 'minutes' ? `Your ${TRIAL_MINUTES} trial minutes are used. Choose a plan to keep calling.` : 'Your free trial has ended. Choose a plan to keep calling.';
}
