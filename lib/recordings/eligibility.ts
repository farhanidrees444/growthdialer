export const MIN_PLAYABLE_RECORDING_SECONDS = 5;
export const PLAYABLE_RECORDING_DURATION_FILTER =
  `recording_duration_seconds.gt.${MIN_PLAYABLE_RECORDING_SECONDS},and(recording_duration_seconds.is.null,duration_seconds.gt.${MIN_PLAYABLE_RECORDING_SECONDS})`;

export function parseRecordingDurationSeconds(value: string | null | undefined): number | null {
  if (!value) return null;
  const duration = Number.parseInt(value, 10);
  return Number.isFinite(duration) ? duration : null;
}

/** Seconds of a saved recording. The voice service gives either a length or a start and an end. */
export function savedRecordingSeconds(p: { recording_duration_millis?: number; recording_started_at?: string; recording_ended_at?: string }): number | null {
  if (p.recording_duration_millis) return Math.round(p.recording_duration_millis / 1000);
  const ms = Date.parse(p.recording_ended_at ?? '') - Date.parse(p.recording_started_at ?? '');
  return Number.isFinite(ms) && ms > 0 ? Math.max(1, Math.round(ms / 1000)) : null;
}

export function isPlayableRecordingDuration(duration: number | null | undefined): boolean {
  return typeof duration === 'number' && duration > MIN_PLAYABLE_RECORDING_SECONDS;
}
