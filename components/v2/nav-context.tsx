'use client';

import { createContext, useContext, useEffect } from 'react';
import type { Feature, Role } from '@/lib/nav';
import { OPEN, type Limits } from '@/lib/v2/plan';

export interface NavState { role: Role; features: readonly Feature[]; /** What the account's plan opens. Open until it is known; the server checks every action anyway. */ limits: Limits; openSearch: () => void; openKeys: () => void; setFocus: (on: boolean) => void }
export const NavContext = createContext<NavState>({ role: 'rep', features: [], limits: OPEN, openSearch: () => undefined, openKeys: () => undefined, setFocus: () => undefined });
export const useNav = () => useContext(NavContext);

/** While `on`, the side menu folds itself away so only the call is in view. It comes back afterwards. */
export function useFocusMode(on: boolean) {
  const { setFocus } = useNav();
  useEffect(() => { setFocus(on); return () => setFocus(false); }, [on, setFocus]);
}

let sequenceAt = 0;
/** Called when the first key of a two-key shortcut (G, then a letter) is pressed. */
export function markSequence(on: boolean) { sequenceAt = on ? Date.now() : 0; }
export function sequencePending(): boolean { return Date.now() - sequenceAt < 1200; }

/** Page-level single keys (like the Dialer's) stay quiet while a two-key shortcut or a pop-up is in progress. */
export function keysBlocked(): boolean {
  return sequencePending() || Boolean(document.querySelector('[data-v2-modal]'));
}

export const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
