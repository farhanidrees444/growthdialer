'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { acceptSetupEmail } from '@/lib/auth/actions';

export function SetupLinkCatcher() {
  const [state, setState] = useState<'checking' | 'bad'>('checking');

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    // Remove the token from the address bar and history right away.
    window.history.replaceState(null, '', window.location.pathname);
    const token = hash.get('access_token');
    (token ? acceptSetupEmail(token) : Promise.resolve({ ok: false }))
      .then((r) => {
        if (r.ok) window.location.replace('/setup');
        else setState('bad');
      })
      .catch(() => setState('bad'));
  }, []);

  if (state === 'checking') return <p className="text-[13px] text-muted">One moment…</p>;
  return (
    <div className="space-y-3 text-[13px] text-muted">
      <p>This link did not work. It may have expired or been used already.</p>
      <Link href="/setup" className="font-medium text-fg underline">
        Send a new link
      </Link>
    </div>
  );
}
