'use client';

import { useSyncExternalStore } from 'react';
import { hasPassedMicCheck, MIC_CHECK_EVENT } from '@/lib/onboarding/mic-check-storage';
import { areaCodeForTimezone, type LikelyAreaCode } from '@/lib/onboarding/area-code';
import { isActivationDismissed, ACTIVATION_DISMISS_EVENT } from '@/lib/onboarding/activation-storage';

function subscribeTo(events: string[]) {
  return (onChange: () => void) => {
    events.forEach((e) => window.addEventListener(e, onChange));
    return () => events.forEach((e) => window.removeEventListener(e, onChange));
  };
}

const subscribeMic = subscribeTo([MIC_CHECK_EVENT, 'storage']);
const subscribeDismiss = subscribeTo([ACTIVATION_DISMISS_EVENT, 'storage']);
const subscribeNever = () => () => {};

/** Mic check passed in this browser (localStorage). False during SSR. */
export function useMicCheckPassed(): boolean {
  return useSyncExternalStore(subscribeMic, hasPassedMicCheck, () => false);
}

/** Activation checklist dismissed in this browser. True during SSR so it never flashes. */
export function useActivationDismissed(): boolean {
  return useSyncExternalStore(subscribeDismiss, isActivationDismissed, () => true);
}

function readTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    return null;
  }
}

/** Likely US area code from the browser timezone; null on the server or outside the US. */
export function useLikelyAreaCode(): LikelyAreaCode | null {
  const tz = useSyncExternalStore(subscribeNever, readTimeZone, () => null);
  return areaCodeForTimezone(tz);
}
