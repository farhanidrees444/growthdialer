'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Headphones, X } from 'lucide-react';
import { toast } from 'sonner';
import { usePhone } from '@/components/v2/phone';
import { Tabs } from '@/components/v2/ui';

type Mode = 'listen' | 'speak' | 'join';
interface Now { id: string; name: string; pass: string | null; state: 'joining' | 'on'; mode: Mode }

/** Being on a colleague's live call. Leaving the page leaves the call. */
export function useListen() {
  const { startListening, stopListening, listenMic, state } = usePhone();
  const [now, setNow] = useState<Now | null>(null);
  const keyRef = useRef('');
  const stop = useCallback(() => { keyRef.current = ''; stopListening(); setNow(null); }, [stopListening]);
  useEffect(() => () => { if (keyRef.current) stopListening(); }, [stopListening]);

  const start = async (id: string, name: string) => {
    if (state.call && state.call.phase !== 'ended') { toast('Finish your own call first.'); return; }
    stop();
    const key = crypto.randomUUID();
    keyRef.current = key;
    setNow({ id, name, pass: null, state: 'joining', mode: 'listen' });
    startListening(key, (s: 'on' | 'off') => {
      if (keyRef.current !== key) return;
      if (s === 'on') { setNow((n) => (n ? { ...n, state: 'on' } : n)); return; }
      keyRef.current = ''; setNow(null); toast('You are off this call.');
    });
    try {
      const res = await fetch('/api/v2/team/listen', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ person: id, key }) });
      const body = (await res.json().catch(() => ({}))) as { pass?: string; error?: string };
      if (keyRef.current !== key) return;
      if (!res.ok || !body.pass) { stop(); toast.error(body.error ?? 'We could not put you on this call. Try again.'); return; }
      setNow((n) => (n ? { ...n, pass: body.pass! } : n));
    } catch { if (keyRef.current === key) { stop(); toast.error('We could not put you on this call. Check your connection and try again.'); } }
  };
  const change = async (mode: Mode) => {
    if (!now?.pass || mode === now.mode) return;
    const key = keyRef.current;
    // Your microphone is off until the service says who can hear you.
    listenMic(false);
    const ok = await fetch('/api/v2/team/listen', { method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass: now.pass, mode }) }).then((r) => r.ok).catch(() => false);
    if (keyRef.current !== key) return;
    if (!ok) { listenMic(now.mode !== 'listen'); toast.error('We could not change this. Try again.'); return; }
    listenMic(mode !== 'listen');
    setNow((n) => (n ? { ...n, mode } : n));
  };
  return { now, start, stop, change };
}

export function ListenBar({ listen }: { listen: ReturnType<typeof useListen> }) {
  const n = listen.now;
  if (!n) return null;
  const first = n.name.split(' ')[0];
  const words = n.state === 'joining' ? 'Joining the call' : n.mode === 'listen' ? 'You hear both. Nobody hears you.' : n.mode === 'speak' ? `Only ${first} hears you.` : 'Everyone on the call hears you.';
  return (
    <div className="listen-bar bleed" role="status">
      <Headphones size={19} aria-hidden="true" />
      <div className="listen-who"><b>{n.name}’s call</b><small>{words}</small></div>
      {n.state === 'on' && n.pass && <Tabs label="What you do on this call" value={n.mode} onChange={(m) => void listen.change(m)} options={[{ value: 'listen' as const, label: 'Listen' }, { value: 'speak' as const, label: `Speak to ${first}` }, { value: 'join' as const, label: 'Join' }]} />}
      <button type="button" className="btn" onClick={listen.stop}><X size={16} aria-hidden="true" />Leave</button>
    </div>
  );
}
