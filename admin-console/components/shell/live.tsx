'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

const EVERY_MS = 20_000;

/**
 * Keeps every console page live: re-fetches the server data every 20 s while
 * the tab is visible and nothing is being typed, and shows when it last did.
 */
export function LiveRefresh() {
  const router = useRouter();
  const [last, setLast] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const tick = () => {
      setNow(Date.now());
      const el = document.activeElement;
      const typing = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el instanceof HTMLElement && el.isContentEditable);
      if (document.visibilityState !== 'visible' || typing) return;
      if (Date.now() - last >= EVERY_MS) {
        router.refresh();
        setLast(Date.now());
      }
    };
    const id = window.setInterval(tick, 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        router.refresh();
        setLast(Date.now());
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [router, last]);

  const ago = Math.max(0, Math.round((now - last) / 1000));
  return (
    <span className="hidden items-center gap-1.5 text-[11.5px] text-bar-muted md:inline-flex" title="This page refreshes itself every 20 seconds">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
      </span>
      Live · {ago < 3 ? 'just now' : `${ago}s ago`}
    </span>
  );
}
