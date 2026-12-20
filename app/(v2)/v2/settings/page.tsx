'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Card, PageHeader } from '@/components/v2/ui';

interface SettingsData { noiseCancellation: boolean; forwardNumber: string | null; available: boolean }

export default function SettingsPage() {
  const [data, setData] = useState<SettingsData | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [forward, setForward] = useState('');
  const [forwardSaving, setForwardSaving] = useState(false);
  const [forwardMessage, setForwardMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/v2/settings', { credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      const loaded = (await res.json()) as SettingsData;
      setData(loaded);
      setForward(loaded.forwardNumber ?? '');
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

  const saveForward = async (value: string | null) => {
    if (!data || forwardSaving) return;
    setForwardSaving(true);
    setForwardMessage(null);
    try {
      const res = await fetch('/api/v2/settings', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forwardNumber: value }),
      });
      const body = (await res.json().catch(() => ({}))) as Partial<SettingsData> & { error?: string };
      if (!res.ok) {
        setForwardMessage({ ok: false, text: res.status === 400 && body.error ? body.error : 'We could not save this setting. Try again.' });
        return;
      }
      const saved = body.forwardNumber ?? null;
      setData({ ...data, forwardNumber: saved });
      setForward(saved ?? '');
      setForwardMessage({ ok: true, text: saved ? `Forwarding is on. Calls you cannot take in the app ring ${saved}.` : 'Forwarding is off. Calls you cannot take go to voicemail.' });
    } catch {
      setForwardMessage({ ok: false, text: 'We could not save this setting. Try again.' });
    } finally {
      setForwardSaving(false);
    }
  };

  const forwardOn = Boolean(data?.forwardNumber);
  const on = data?.noiseCancellation === true;
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeader title="Settings" sub="Call audio and call forwarding. Numbers, recording, billing and the rest are still in the current settings." />

      <Card className="px-6 py-5">
        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-0 flex-1 basis-72">
            <h2 className="m-0 text-base font-semibold" id="nc-label">Noise cancellation</h2>
            <p className="m-0 mt-1 text-sm leading-relaxed text-[var(--mute)]" id="nc-help">
              Removes background noise from your voice before the other person hears it. Works on outgoing calls and on incoming calls you answer.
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

      <Card className="px-6 py-5" delay={0.05}>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="m-0 flex-1 text-base font-semibold">Forward calls to your phone</h2>
          <span className="text-sm font-semibold" style={{ color: forwardOn ? 'var(--ok)' : 'var(--mute)' }}>{forwardOn ? 'On' : 'Off'}</span>
        </div>
        <p className="m-0 mt-1 text-sm leading-relaxed text-[var(--mute)]">
          When the app is closed, or a call rings here and nobody answers, the call rings this phone instead of going to voicemail.
          Calls you decline still go to voicemail. A forwarded call is charged like a normal outgoing call to this number.
        </p>
        <form
          className="mt-4 flex flex-wrap items-start gap-3"
          onSubmit={(e) => { e.preventDefault(); if (forward.trim()) void saveForward(forward.trim()); }}
        >
          <div className="min-w-0 flex-1 basis-56">
            <label htmlFor="forward-number" className="text-[13px] font-semibold">Phone number, with country code</label>
            <input
              id="forward-number"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={forward}
              onChange={(e) => { setForward(e.target.value); setForwardMessage(null); }}
              placeholder="+1 555 123 4567"
              disabled={!data}
              className="num mt-1.5 min-h-11 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-3 pt-[26px]">
            <button type="submit" className="btn btn-primary" disabled={!data || forwardSaving || !forward.trim() || forward.trim() === data.forwardNumber}>
              {forwardSaving ? 'Saving…' : forwardOn ? 'Change number' : 'Turn on forwarding'}
            </button>
            {forwardOn && (
              <button type="button" className="btn" disabled={forwardSaving} onClick={() => void saveForward(null)}>Turn off</button>
            )}
          </div>
        </form>
        {forwardMessage && (
          <p role={forwardMessage.ok ? 'status' : 'alert'} className="m-0 mt-3 text-sm" style={{ color: forwardMessage.ok ? 'var(--ok)' : 'var(--bad)' }}>{forwardMessage.text}</p>
        )}
      </Card>

      <Link href="/settings" className="btn w-fit no-underline">Open all other settings</Link>
    </div>
  );
}
