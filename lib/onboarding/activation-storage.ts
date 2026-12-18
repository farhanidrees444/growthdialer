/** Per-browser "hide the activation checklist" flag (localStorage). */
const DISMISS_KEY = 'gd-activation-dismissed';
export const ACTIVATION_DISMISS_EVENT = 'gd:activation-dismissed';

export function isActivationDismissed(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissActivationChecklist(): void {
  try {
    window.localStorage.setItem(DISMISS_KEY, '1');
  } catch {
    /* storage unavailable — dismissal won't persist */
  }
  try {
    window.dispatchEvent(new Event(ACTIVATION_DISMISS_EVENT));
  } catch {
    /* ignore */
  }
}
