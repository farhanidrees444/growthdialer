'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { usePhone } from '@/components/v2/phone';
import { phoneInfo } from '@/lib/v2/phone-info';

type Permission = 'default' | 'granted' | 'denied' | 'unsupported';
const listeners = new Set<() => void>();
const read = (): Permission => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);

/** Whether this browser may tell you about a call while you are in another tab. */
export function useCallAlerts(): { permission: Permission; ask: () => Promise<Permission> } {
  const permission = useSyncExternalStore((f) => { listeners.add(f); window.addEventListener('focus', f); return () => { listeners.delete(f); window.removeEventListener('focus', f); }; }, read, () => 'default' as Permission);
  const ask = async () => {
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') await Notification.requestPermission().catch(() => undefined);
    listeners.forEach((f) => f());
    return read();
  };
  return { permission, ask };
}

/** While someone rings: a notification if you are elsewhere, and the caller in the tab's title. */
export function CallAlert() {
  const { state } = usePhone();
  const call = state.call;
  const ringing = call?.phase === 'ringing' && call.direction === 'incoming';
  const who = ringing ? call.name ?? (/^\+\d/.test(call.number) ? phoneInfo(call.number).text : call.number) : null;
  useEffect(() => {
    if (!who) return undefined;
    const title = document.title;
    document.title = `${who} is calling`;
    let note: Notification | null = null;
    if (read() === 'granted' && (document.hidden || !document.hasFocus())) {
      try {
        note = new Notification(`${who} is calling`, { body: 'Click to open GrowthDialer and answer.', tag: 'gd-incoming-call', requireInteraction: true });
        note.onclick = () => { window.focus(); note?.close(); };
      } catch { /* some phones only allow this from the background */ }
    }
    return () => { document.title = title; note?.close(); };
  }, [who]);
  return null;
}
