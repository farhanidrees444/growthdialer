'use client';

import { createContext, useContext } from 'react';
import type { Role } from '@/lib/nav';

export interface NavState { role: Role; openSearch: () => void; openKeys: () => void }
export const NavContext = createContext<NavState>({ role: 'rep', openSearch: () => undefined, openKeys: () => undefined });
export const useNav = () => useContext(NavContext);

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
