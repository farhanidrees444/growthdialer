/** Mic check result is per-browser, so it lives in localStorage (no DB table). */
const MIC_CHECK_KEY = 'gd-mic-check-passed';
export const MIC_CHECK_EVENT = 'gd:mic-check-changed';

export function hasPassedMicCheck(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(MIC_CHECK_KEY) === '1';
  } catch {
    return false;
  }
}

export function markMicCheckPassed(): void {
  try {
    window.localStorage.setItem(MIC_CHECK_KEY, '1');
  } catch {
    /* storage unavailable (private mode / blocked) — progress just won't persist */
  }
  try {
    window.dispatchEvent(new Event(MIC_CHECK_EVENT));
  } catch {
    /* ignore */
  }
}
