'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { addWords, type Word } from '@/lib/v2/live-words';

/** Words of the call on screen. `key` changes with every call; `find` gives the call's saved id. */
export function useLiveWords(key: number | null, talking: boolean, find: () => Promise<string | null>): { words: Word[]; on: boolean; needsRecording: boolean } {
  const [state, setState] = useState<{ key: number | null; words: Word[]; on: boolean }>({ key: null, words: [], on: false });
  const [offKey, setOffKey] = useState<number | null>(null);
  const findRef = useRef(find);
  useEffect(() => { findRef.current = find; });
  // Kept through hold: only a new call or the end of this one closes the line of words.
  useEffect(() => {
    if (key === null || !talking) return undefined;
    let alive = true;
    let close: (() => void) | null = null;
    const start = async () => {
      for (let i = 0; alive && i < 8; i += 1) {
        const id = await findRef.current().catch(() => null);
        if (id) {
          const res = await fetch('/api/v2/words', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ call: id }) }).catch(() => null);
          const data = (await res?.json().catch(() => null)) as { started?: boolean; channel?: string; reason?: string } | null;
          if (!alive) return;
          if (data?.started && data.channel) {
            const db = createClient();
            const channel = db.channel(data.channel)
              .on('broadcast', { event: 'words' }, ({ payload }) => setState((s) => ({ key, on: true, words: addWords(s.key === key ? s.words : [], payload as Word) })))
              .subscribe();
            close = () => { void db.removeChannel(channel); };
            setState((s) => ({ key, on: true, words: s.key === key ? s.words : [] }));
            return;
          }
          if (data?.reason === 'recording_off') { setOffKey(key); return; }
          if (data?.reason !== 'not_recorded' && data?.reason !== 'no_call') return;
        }
        await new Promise((r) => window.setTimeout(r, 1200));
      }
    };
    void start();
    return () => { alive = false; close?.(); };
  }, [key, talking]);
  const needsRecording = key !== null && offKey === key;
  return state.key === key && key !== null ? { words: state.words, on: state.on, needsRecording } : { words: [], on: false, needsRecording };
}

/** Everything said so far, newest at the bottom. */
export function WordList({ words, them, needsRecording }: { words: Word[]; them: string; needsRecording: boolean }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [words]);
  if (needsRecording) return <p className="mute m-0">Live words work on recorded calls. Turn on “Record calls” in <Link href="/v2/settings" className="link">Settings</Link> to see them on your next call.</p>;
  if (words.length === 0) return <p className="mute m-0">Words appear here as you both talk.</p>;
  return (
    <div className="words" role="log" aria-label="What is being said">
      {words.map((w, i) => <p key={i} data-who={w.who ?? 'unknown'}>{w.who && <b>{w.who === 'you' ? 'You' : them}</b>}{w.text}</p>)}
      <div ref={end} />
    </div>
  );
}
