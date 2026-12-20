'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Card, PageHeader } from '@/components/v2/ui';

interface SettingsData { noiseCancellation: boolean; available: boolean }

export default function SettingsPage() {
  const [data, setData] = useState<SettingsData | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/v2/settings', { credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      setData((await res.json()) as SettingsData);
    } catch {
      setMessage({ ok: false, text: 'We could not load your settings. Refresh to try again.' });
    }
  }, []);
  useEffect(() => { queueMicrotask(() => void load()); }, [load]);

  const toggle = async () => {
    if (!data || saving) return;
    const next = !data.noiseCancellation;
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch('/api/v2/settings', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noiseCancellation: next }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setData({ ...data, noiseCancellation: next });
      setMessage({ ok: true, text: next ? 'Noise cancellation is on. It applies from your next call.' : 'Noise cancellation is off.' });
    } catch {
      setMessage({ ok: false, text: 'We could not save this setting. Try again.' });
    } finally {
      setSaving(false);
    }
  };

  const on = data?.noiseCancellation === true;
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeader title="Settings" sub="Call audio. Numbers, recording, billing and the rest are still in the current settings." />

      <Card className="px-6 py-5">
        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-0 flex-1 basis-72">
            <h2 className="m-0 text-base font-semibold" id="nc-label">Noise cancellation</h2>
            <p className="m-0 mt-1 text-sm leading-relaxed text-[var(--mute)]" id="nc-help">
              Removes background noise from your voice before the other person hears it. Works on outgoing calls.
              Your microphone already removes echo on every call; this adds a second, stronger filter.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-labelledby="nc-label"
            aria-describedby="nc-help"
            disabled={!data || saving || data.available === false}
            onClick={() => void toggle()}
            className="relative h-8 w-14 shrink-0 rounded-full transition-colors disabled:opacity-50"
            style={{ background: on ? 'var(--ok)' : '#c9cdd6' }}
          >
            <span
              aria-hidden="true"
              className="absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all"
              style={{ left: on ? 28 : 4 }}
            />
          </button>
          <span className="w-8 text-sm font-semibold" style={{ color: on ? 'var(--ok)' : 'var(--mute)' }}>{on ? 'On' : 'Off'}</span>
        </div>
        {data?.available === false && (
          <p className="m-0 mt-3 text-sm text-[var(--wait)]">This setting is being set up and will be available shortly.</p>
        )}
        {message && (
          <p role="status" className="m-0 mt-3 text-sm" style={{ color: message.ok ? 'var(--ok)' : 'var(--bad)' }}>{message.text}</p>
        )}
      </Card>

      <Link href="/settings" className="btn w-fit no-underline">Open all other settings</Link>
    </div>
  );
}
