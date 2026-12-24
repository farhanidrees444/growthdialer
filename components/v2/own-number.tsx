'use client';

import { useCallback, useEffect, useState } from 'react';
import { PhoneNumber } from '@/components/v2/phone-number';

export interface Own { ready: boolean; number: string | null; pending: string | null }

/** Your own phone number, when you call from it. */
export function useOwnNumber() {
  const [own, setOwn] = useState<Own | null>(null);
  const reload = useCallback(async () => {
    try {
      const res = await fetch('/api/v2/own-number', { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      setOwn((await res.json()) as Own);
    } catch { setOwn((was) => was ?? { ready: false, number: null, pending: null }); }
  }, []);
  useEffect(() => { queueMicrotask(() => void reload()); }, [reload]);
  return { own, reload };
}

/** Connect the phone you already have: write the number, get a code, type the code. */
export function OwnNumber({ own, onChanged }: { own: Own; onChanged: () => Promise<void> | void }) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [again, setAgain] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');

  const ask = async (method: 'POST' | 'PUT' | 'DELETE', body?: object): Promise<boolean> => {
    setBusy(true); setError(''); setNote('');
    try {
      const res = await fetch('/api/v2/own-number', { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) { setError(data.error ?? 'Something went wrong. Try again.'); return false; }
      await onChanged();
      return true;
    } catch { setError('We could not reach the server. Check your connection.'); return false; } finally { setBusy(false); }
  };
  const send = async (to: string, by: 'sms' | 'call') => {
    if (await ask('POST', { phone: to, by })) { setCode(''); setAgain(false); setNote(by === 'sms' ? 'We sent a text with a code.' : 'We are calling you now. The code is read out twice.'); }
  };

  const entering = own.pending && !again;
  return (
    <div className="own">
      {own.number ? (
        <div className="own-row"><PhoneNumber value={own.number} className="big" /><span className="tag tag-green">Confirmed</span><button type="button" className="btn btn-40" disabled={busy} onClick={() => void ask('DELETE')}>{busy ? 'One moment…' : 'Remove'}</button></div>
      ) : entering ? (
        <form onSubmit={(e) => { e.preventDefault(); if (code.trim()) void ask('PUT', { code }); }}>
          <label className="formrow"><span>Code sent to <PhoneNumber value={own.pending!} /></span><input className="field num" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={12} autoFocus /></label>
          <button type="submit" className="btn btn-lg btn-primary" disabled={busy || !code.trim()}>{busy ? 'Checking…' : 'Confirm'}</button>
          <div className="own-more"><button type="button" className="link" disabled={busy} onClick={() => void send(own.pending!, 'call')}>Call me with the code</button><button type="button" className="link" disabled={busy} onClick={() => { setAgain(true); setPhone(own.pending!); setError(''); setNote(''); }}>Use another number</button></div>
        </form>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); if (phone.trim()) void send(phone, 'sms'); }}>
          <label className="formrow">Your phone number<input className="field num" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+1 555 010 0199" maxLength={32} /></label>
          <button type="submit" className="btn btn-lg btn-primary" disabled={busy || !phone.trim()}>{busy ? 'Sending…' : 'Text me a code'}</button>
          <div className="own-more"><button type="button" className="link" disabled={busy || !phone.trim()} onClick={() => void send(phone, 'call')}>Call me instead</button></div>
        </form>
      )}
      {note && !error && <p role="status" className="mute m-0">{note}</p>}
      {error && <p role="alert" className="m-0" style={{ color: 'var(--bad)' }}>{error}</p>}
    </div>
  );
}
