/**
 * Pure dialing-compliance rules (no I/O, no imports) so they can be unit
 * tested with `node --experimental-strip-types --test` and shared by the
 * server-side guard (`lib/compliance/dial-guard.ts`), the dial queue and the
 * recording auto-start logic.
 *
 * Area-code → timezone/state lookup lives in `lib/utils/timezone.ts`; callers
 * pass the resolved `{ tz, state }` (or null when unknown) in here.
 */

/**
 * TCPA-style calling window in the *destination's* local time.
 * Calls are allowed from 08:00 up to (not including) 21:00.
 * Constants for now — no per-workspace settings table exists for this yet.
 */
export const CALLING_WINDOW_START_HOUR = 8;
export const CALLING_WINDOW_END_HOUR = 21;

export type DialBlockReason = 'dnc' | 'calling_hours' | 'sample' | 'unchecked';

/** Generic, vendor-neutral copy shown to end users when a dial is blocked. */
export const DIAL_BLOCK_MESSAGES: Record<DialBlockReason, string> = {
  dnc: 'This contact is on your Do Not Call list',
  unchecked: 'We could not check your Do Not Call list, so no call was made. Try again in a moment.',
  calling_hours: "It's outside calling hours (8am–9pm) for this contact",
  sample: 'This is a sample lead with a fictional number — it can’t be dialed. Import your own leads to make real calls.',
};

/**
 * North American "fictional use" range: NXX-555-0100 through NXX-555-0199.
 * Onboarding sample leads use these numbers; they must never be dialed.
 */
export function isSamplePhone(phone: string | null | undefined): boolean {
  if (!phone) return false;
  let digits = phone.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) digits = digits.slice(1);
  if (digits.length !== 10) return false;
  return digits.slice(3, 6) === '555' && digits.slice(6, 8) === '01';
}

export interface AreaTimezone {
  tz: string;
  state: string;
}

export type DialDecision =
  | {
      allowed: true;
      /** IANA timezone of the destination, or null when unknown (allowed + logged). */
      timezone: string | null;
      unknownTimezone: boolean;
    }
  | {
      allowed: false;
      reason: DialBlockReason;
      message: string;
      timezone: string | null;
    };

/** Local hour (0–23, fractional minutes) in `tz` at `now`. */
export function localHourIn(tz: string, now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: 'numeric',
    minute: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '12') % 24;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  return hour + minute / 60;
}

/** True when `now` is within 08:00–20:59 in `tz`. */
export function isWithinCallingWindow(tz: string, now: Date = new Date(), window?: { from: number; to: number }): boolean {
  const hour = localHourIn(tz, now);
  // A user may shorten the day. The legal hours always hold.
  return hour >= Math.max(CALLING_WINDOW_START_HOUR, window?.from ?? 0) && hour < Math.min(CALLING_WINDOW_END_HOUR, window?.to ?? 24);
}

/**
 * Core allow/deny decision. Sample numbers are always blocked; DNC wins over calling hours.
 * Unknown destination timezone (non-US / unmapped area code) → allowed;
 * the caller is expected to log it.
 */
export function evaluateDial(input: {
  /** Null when the list could not be read. Then nobody is called. */
  dnc: boolean | null;
  area: AreaTimezone | null;
  now?: Date;
  /** Destination is a fictional onboarding sample number (always blocked). */
  sample?: boolean;
  /** The user's own calling hours, inside the legal ones. */
  window?: { from: number; to: number };
}): DialDecision {
  const timezone = input.area?.tz ?? null;
  if (input.sample) {
    return { allowed: false, reason: 'sample', message: DIAL_BLOCK_MESSAGES.sample, timezone };
  }
  if (input.dnc) {
    return { allowed: false, reason: 'dnc', message: DIAL_BLOCK_MESSAGES.dnc, timezone };
  }
  if (input.dnc === null) {
    return { allowed: false, reason: 'unchecked', message: DIAL_BLOCK_MESSAGES.unchecked, timezone };
  }
  if (!input.area) {
    return { allowed: true, timezone: null, unknownTimezone: true };
  }
  if (!isWithinCallingWindow(input.area.tz, input.now, input.window)) {
    return {
      allowed: false,
      reason: 'calling_hours',
      message: isWithinCallingWindow(input.area.tz, input.now) ? "It's outside the calling hours you set for this contact" : DIAL_BLOCK_MESSAGES.calling_hours,
      timezone,
    };
  }
  return { allowed: true, timezone, unknownTimezone: false };
}

/** A lead row counts as Do-Not-Call if flagged or dispositioned as such. */
export function isLeadDnc(lead: { dnc?: boolean | null; status?: string | null } | null | undefined): boolean {
  if (!lead) return false;
  return lead.dnc === true || lead.status === 'do_not_call';
}

// ── Recording consent ────────────────────────────────────────────────────────

export const RECORDING_CONSENT_MODES = ['off', 'announce', 'no_record_all_party_states'] as const;
export type RecordingConsentMode = (typeof RECORDING_CONSENT_MODES)[number];

/** Anything unrecognized (incl. missing column / null) falls back to 'off'. */
export function parseRecordingConsentMode(value: unknown): RecordingConsentMode {
  return (RECORDING_CONSENT_MODES as readonly string[]).includes(value as string)
    ? (value as RecordingConsentMode)
    : 'off';
}

/**
 * US states commonly treated as all-party (two-party) consent for call
 * recording. LEGAL REVIEW NEEDED before relying on this list — statutes,
 * case law and exceptions (e.g. business-extension, expectation of privacy)
 * vary and change. Keep this the single source of truth.
 */
export const ALL_PARTY_CONSENT_STATES: ReadonlySet<string> = new Set([
  'CA', 'FL', 'IL', 'MD', 'MA', 'MT', 'NH', 'PA', 'WA', 'CT', 'DE', 'NV', 'OR',
]);

/** Spoken on the answered prospect leg when mode is 'announce'. */
export const RECORDING_NOTICE_TEXT = 'This call may be recorded for quality purposes.';

export interface RecordingPlan {
  record: boolean;
  announce: boolean;
}

/**
 * Decide whether to record / announce for a remote party in `state`
 * (two-letter code from the area-code map, or null when unknown).
 */
export function planRecording(mode: RecordingConsentMode, state: string | null): RecordingPlan {
  if (mode === 'announce') return { record: true, announce: true };
  if (mode === 'no_record_all_party_states' && state && ALL_PARTY_CONSENT_STATES.has(state)) {
    return { record: false, announce: false };
  }
  return { record: true, announce: false };
}
