'use client';

import { useEffect, useState } from 'react';
import { formatDuration } from '@/lib/v2/call-view';
import { phoneInfo } from '@/lib/v2/phone-info';
import type { LiveNow } from '@/lib/v2/team-live';

const EVERY = 6000;

/** Asks who is on the phone, again and again while the page is in view. */
export function useLiveNow(on: boolean): { live: LiveNow[]; canListen: boolean } {
  const [live, setLive] = useState<LiveNow[]>([]);
  const [canListen, setCanListen] = useState(false);
  useEffect(() => {
    if (!on) return undefined;
    let alive = true, misses = 0;
    const ask = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const res = await fetch('/api/v2/team/live', { credentials: 'same-origin', cache: 'no-store' });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { live: LiveNow[]; listen?: boolean };
        misses = 0;
        if (alive) { setLive(body.live); setCanListen(body.listen === true); }
      } catch { misses += 1; if (alive && misses > 2) setLive([]); }
    };
    queueMicrotask(() => void ask());
    const timer = window.setInterval(() => void ask(), EVERY);
    const back = () => void ask();
    document.addEventListener('visibilitychange', back);
    return () => { alive = false; window.clearInterval(timer); document.removeEventListener('visibilitychange', back); };
  }, [on]);
  return { live, canListen };
}

/** "On a call 2:13", and with whom. */
export function OnPhone({ now: n }: { now: LiveNow }) {
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setAt(Date.now());
    queueMicrotask(tick);
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);
  const who = n.who ?? (n.number ? phoneInfo(n.number).text : 'Hidden number');
  const seconds = at === null ? 0 : Math.max(0, Math.floor((at - Date.parse(n.since)) / 1000));
  return (
    <span className="on-phone" data-state={n.state}>
      <b><i aria-hidden="true" />{n.state === 'talking' ? <>On a call <span className="num">{formatDuration(seconds)}</span></> : n.incoming ? 'Being called' : n.lines > 1 ? `Dialing ${n.lines} people` : 'Dialing'}</b>
      {n.lines <= 1 && <small title={who}>{who}</small>}
    </span>
  );
}
