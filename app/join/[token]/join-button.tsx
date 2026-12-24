'use client';

import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export function JoinButton({ token, signOut = false }: { token: string; signOut?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const go = async () => {
    setBusy(true); setError('');
    try {
      if (signOut) { await createClient().auth.signOut(); window.location.reload(); return; }
      const res = await fetch('/api/v2/team/join', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.ok) { window.location.href = '/v2'; return; }
      setError(body.error ?? 'We could not add you to the team. Try again.');
    } catch { setError('No connection. Check your internet and try again.'); }
    setBusy(false);
  };
  return (
    <>
      <button type="button" className="btn btn-lg btn-primary" disabled={busy} onClick={() => void go()}>{busy ? 'One moment…' : signOut ? 'Sign out and use another address' : 'Join the team'}</button>
      {error && <div role="alert" className="text-[13px]" style={{ color: '#d9363e' }}>{error}</div>}
    </>
  );
}
