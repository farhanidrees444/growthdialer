'use client';

import Link from 'next/link';
import { VoicemailMessage } from '@/components/v2/voicemail-message';
import { useCallback, useEffect, useState } from 'react';
import { Card, LoadError, PageHeader } from '@/components/v2/ui';
import { createClient } from '@/lib/supabase/client';
import { useSupabaseSession } from '@/lib/supabase/hooks';

type Notice = 'off' | 'announce' | 'no_record_all_party_states';
interface SettingsData {
  noiseCancellation: boolean;
  forwardNumber: string | null;
  recordCalls: boolean;
  recordingNotice: Notice | null;
  ringSeconds: number;
}
type Msg = { ok: boolean; text: string } | null;

const NOTICE: Array<{ value: Notice; label: string; text: string }> = [
  { value: 'off', label: 'No announcement', text: 'Calls are recorded without telling the other person.' },
  { value: 'announce', label: 'Announce it', text: 'The other person hears "This call may be recorded for quality purposes" when they answer.' },
  { value: 'no_record_all_party_states', label: 'Skip strict states', text: 'Calls to US states that need everyone to agree (such as California and Florida) are not recorded.' },
];

function Switch({ on, disabled, labelId, helpId, onToggle }: { on: boolean; disabled: boolean; labelId: string; helpId: string; onToggle: () => void }) {
  return (
    <div className="flex shrink-0 items-center gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={labelId}
        aria-describedby={helpId}
        disabled={disabled}
        onClick={onToggle}
        className="relative h-8 w-14 rounded-full transition-colors disabled:opacity-50"
        style={{ background: on ? 'var(--ok)' : '#c9cdd6' }}
      >
        <span aria-hidden="true" className="absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all" style={{ left: on ? 28 : 4 }} />
      </button>
      <span className="w-7 text-sm font-semibold" style={{ color: on ? 'var(--ok)' : 'var(--mute)' }}>{on ? 'On' : 'Off'}</span>
    </div>
  );
}

function Row({ id, title, text, children }: { id: string; title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-4 border-t border-[var(--line)] py-4">
      <div className="min-w-0 flex-1 basis-72">
        <h3 className="m-0 text-sm font-semibold" id={`${id}-label`}>{title}</h3>
        <p className="m-0 mt-0.5 text-[13px] leading-relaxed text-[var(--mute)]" id={`${id}-help`}>{text}</p>
      </div>
      {children}
    </div>
  );
}

function Message({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return <p role={msg.ok ? 'status' : 'alert'} className="m-0 mt-3 text-sm" style={{ color: msg.ok ? 'var(--ok)' : 'var(--bad)' }}>{msg.text}</p>;
}

export default function SettingsPage() {
  const session = useSupabaseSession();
  const [data, setData] = useState<SettingsData | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [callMsg, setCallMsg] = useState<Msg>(null);
  const [recMsg, setRecMsg] = useState<Msg>(null);
  const [profileMsg, setProfileMsg] = useState<Msg>(null);
  const [forward, setForward] = useState('');
  const [ring, setRing] = useState(25);
  const [name, setName] = useState<string | null>(null);

  const email = session?.user?.email ?? '';
  const savedName = ((session?.user?.user_metadata?.full_name as string | undefined) ?? '').trim();
  const nameValue = name ?? savedName;

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/v2/settings', { credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      const loaded = (await res.json()) as SettingsData;
      setData(loaded);
      setForward(loaded.forwardNumber ?? '');
      setRing(loaded.ringSeconds);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { queueMicrotask(() => void load()); }, [load]);

  /** Save one change and show the result next to the section it belongs to. */
  const save = async (patch: Partial<SettingsData>, done: (saved: SettingsData) => string, show: (m: Msg) => void) => {
    if (!data || saving) return;
    setSaving(true);
    show(null);
    try {
      const res = await fetch('/api/v2/settings', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const body = (await res.json().catch(() => ({}))) as SettingsData & { error?: string };
      if (!res.ok) {
        show({ ok: false, text: res.status === 400 && body.error ? body.error : 'We could not save this setting. Try again.' });
        return;
      }
      setData(body);
      setForward(body.forwardNumber ?? '');
      setRing(body.ringSeconds);
      show({ ok: true, text: done(body) });
    } catch {
      show({ ok: false, text: 'We could not save this setting. Check your connection and try again.' });
    } finally {
      setSaving(false);
    }
  };

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const next = nameValue.trim();
    if (!next || saving) return;
    setSaving(true);
    setProfileMsg(null);
    try {
      const { error } = await createClient().auth.updateUser({ data: { full_name: next } });
      if (error) throw error;
      setName(next);
      setProfileMsg({ ok: true, text: 'Name saved.' });
    } catch {
      setProfileMsg({ ok: false, text: 'We could not save your name. Try again.' });
    } finally {
      setSaving(false);
    }
  };

  const forwardOn = Boolean(data?.forwardNumber);
  const off = !data || saving;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeader title="Settings" sub="Your profile, how calls reach you, and recording." />
      {failed && !data && <LoadError retry={() => void load()} />}

      <Card className="px-6 py-5">
        <h2 className="m-0 text-base font-semibold">Profile</h2>
        <form onSubmit={saveName} className="mt-4 flex flex-wrap items-end gap-3">
          <div className="min-w-0 flex-1 basis-56">
            <label htmlFor="profile-name" className="block text-[13px] font-semibold">Your name</label>
            <input
              id="profile-name"
              value={nameValue}
              maxLength={80}
              autoComplete="name"
              onChange={(e) => { setName(e.target.value); setProfileMsg(null); }}
              className="mt-1.5 min-h-11 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
            />
          </div>
          <div className="min-w-0 flex-1 basis-56">
            <div className="text-[13px] font-semibold">Email</div>
            <div className="mt-1.5 flex min-h-11 items-center truncate rounded-lg bg-[var(--bg)] px-3 text-sm text-[var(--mute)]">{email || ' '}</div>
          </div>
          <button type="submit" className="btn btn-primary" disabled={saving || !nameValue.trim() || nameValue.trim() === savedName}>Save name</button>
        </form>
        <Message msg={profileMsg} />
      </Card>

      <Card className="px-6 py-5" delay={0.05}>
        <h2 className="m-0 mb-4 text-base font-semibold">Calling</h2>
        <Row id="nc" title="Noise cancellation" text="Removes background noise from your voice before the other person hears it, on outgoing calls and incoming calls you answer.">
          <Switch
            on={data?.noiseCancellation === true}
            disabled={off}
            labelId="nc-label"
            helpId="nc-help"
            onToggle={() => void save({ noiseCancellation: !data?.noiseCancellation }, (s) => (s.noiseCancellation ? 'Noise cancellation is on. It applies from your next call.' : 'Noise cancellation is off.'), setCallMsg)}
          />
        </Row>
        <Row id="ring" title="Ring time" text="How long an incoming call rings in the app before it goes to your phone or voicemail.">
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => { e.preventDefault(); void save({ ringSeconds: ring }, (s) => `Calls now ring for ${s.ringSeconds} seconds.`, setCallMsg); }}
          >
            <label htmlFor="ring-seconds" className="sr-only">Ring time in seconds</label>
            <select id="ring-seconds" value={ring} disabled={off} onChange={(e) => setRing(Number(e.target.value))} className="min-h-11 rounded-lg border border-[var(--line)] bg-white px-3 text-sm">
              {[...new Set([15, 20, 25, 30, 35, 40, 45, 50, 60, ring])].sort((x, y) => x - y).map((s) => <option key={s} value={s}>{s} seconds</option>)}
            </select>
            <button type="submit" className="btn" disabled={off || ring === data?.ringSeconds}>Save</button>
          </form>
        </Row>
        <div className="border-t border-[var(--line)] pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="m-0 flex-1 text-sm font-semibold">Forward calls to your phone</h3>
            <span className="text-sm font-semibold" style={{ color: forwardOn ? 'var(--ok)' : 'var(--mute)' }}>{forwardOn ? 'On' : 'Off'}</span>
          </div>
          <p className="m-0 mt-0.5 text-[13px] leading-relaxed text-[var(--mute)]">
            When the app is closed, or a call rings here and nobody answers, the call rings this phone instead of going to voicemail.
            Calls you decline still go to voicemail. A forwarded call is charged like a normal outgoing call to this number.
          </p>
          <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (forward.trim()) void save({ forwardNumber: forward.trim() }, (s) => `Forwarding is on. Calls you cannot take in the app ring ${s.forwardNumber}.`, setCallMsg); }}>
            <div className="min-w-0 flex-1 basis-56">
              <label htmlFor="forward-number" className="block text-[13px] font-semibold">Phone number, with country code</label>
              <input
                id="forward-number"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={forward}
                disabled={!data}
                onChange={(e) => { setForward(e.target.value); setCallMsg(null); }}
                placeholder="+1 555 123 4567"
                className="num mt-1.5 min-h-11 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={off || !forward.trim() || forward.trim() === data?.forwardNumber}>
              {forwardOn ? 'Change number' : 'Turn on forwarding'}
            </button>
            {forwardOn && <button type="button" className="btn" disabled={saving} onClick={() => void save({ forwardNumber: null }, () => 'Forwarding is off. Calls you cannot take go to voicemail.', setCallMsg)}>Turn off</button>}
          </form>
        </div>
        <Message msg={callMsg} />
      </Card>

      <Card className="px-6 py-5" delay={0.1}>
        <h2 className="m-0 mb-4 text-base font-semibold">Recording</h2>
        <Row id="rec" title="Record calls" text="Records every call so you can play it back in Activity. Only calls longer than 30 seconds are kept.">
          <Switch
            on={data?.recordCalls === true}
            disabled={off}
            labelId="rec-label"
            helpId="rec-help"
            onToggle={() => void save({ recordCalls: !data?.recordCalls }, (s) => (s.recordCalls ? 'Recording is on from your next call.' : 'Recording is off.'), setRecMsg)}
          />
        </Row>
        {data?.recordCalls && data.recordingNotice !== null && (
          <div className="border-t border-[var(--line)] py-4">
            <label htmlFor="rec-notice" className="block text-sm font-semibold">Telling people they are recorded</label>
            <select
              id="rec-notice"
              value={data.recordingNotice}
              disabled={off}
              onChange={(e) => void save({ recordingNotice: e.target.value as Notice }, () => 'Saved.', setRecMsg)}
              className="mt-1.5 min-h-11 w-full max-w-sm rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
            >
              {NOTICE.map((n) => <option key={n.value} value={n.value}>{n.label}</option>)}
            </select>
            <p className="m-0 mt-1.5 text-[13px] leading-relaxed text-[var(--mute)]">
              {NOTICE.find((n) => n.value === data.recordingNotice)?.text} Recording laws differ by place; check what applies to you.
            </p>
          </div>
        )}
        <Message msg={recMsg} />
      </Card>

      <VoicemailMessage />

      <Card className="px-6 py-5" delay={0.12}>
        <h2 className="m-0 text-base font-semibold">Texting registration</h2>
        <p className="m-0 mt-1 text-sm text-[var(--mute)]">US carriers ask every business to register before it can text from its numbers. You do this once.</p>
        <Link href="/v2/settings/texting" className="btn mt-4 w-fit no-underline">Open texting registration</Link>
      </Card>

      <Card className="px-6 py-5" delay={0.15}>
        <h2 className="m-0 text-base font-semibold">Plan and billing</h2>
        <p className="m-0 mt-1 text-sm text-[var(--mute)]">See your plan, change it, or download invoices.</p>
        <Link href="/v2/billing" className="btn mt-4 w-fit no-underline">Open plan and billing</Link>
      </Card>
    </div>
  );
}
