'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Headphones } from 'lucide-react';
import { toast } from 'sonner';
import Link from 'next/link';
import { VoicemailMessage } from '@/components/v2/voicemail-message';
import { LoadError, PageHeader } from '@/components/v2/ui';
import { Pop, Select } from '@/components/v2/controls';
import { SoundPanel } from '@/components/v2/sound-panel';
import { useCallAlerts } from '@/components/v2/call-alert';
import { SetPart, SetRow, Switch } from '@/components/v2/set';
import { PhoneNumber } from '@/components/v2/phone-number';
import { LEGAL_HOURS, hourText, hoursText, readHours, type CallingHours } from '@/lib/v2/calling-hours';
import { createClient } from '@/lib/supabase/client';
import { useSupabaseSession } from '@/lib/supabase/hooks';

type Notice = 'off' | 'announce' | 'no_record_all_party_states';
interface SettingsData {
  noiseCancellation: boolean;
  forwardNumber: string | null;
  recordCalls: boolean;
  recordingNotice: Notice | null;
  ringSeconds: number;
  receptionist: { on: boolean; business: string; notes: string } | null;
}
type Patch = Partial<SettingsData>;

const NOTICE: Array<{ value: Notice; label: string; text: string }> = [
  { value: 'off', label: 'No announcement', text: 'Calls are recorded without telling the other person.' },
  { value: 'announce', label: 'Announce it', text: 'The other person hears "This call may be recorded for quality purposes" when they answer.' },
  { value: 'no_record_all_party_states', label: 'Skip strict states', text: 'Calls to US states that need everyone to agree (such as California and Florida) are not recorded.' },
];

export default function SettingsPage() {
  const session = useSupabaseSession();
  const [data, setData] = useState<SettingsData | null>(null);
  const [failed, setFailed] = useState(false);
  const alerts = useCallAlerts();
  const [saving, setSaving] = useState(false);
  const [forward, setForward] = useState('');
  const [editForward, setEditForward] = useState(false);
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
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { queueMicrotask(() => void load()); }, [load]);

  /** Save one change. Every control on this page saves by itself. */
  const save = async (patch: Patch, done: (saved: SettingsData) => string) => {
    if (!data || saving) return;
    setSaving(true);
    try {
      const res = await fetch('/api/v2/settings', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const body = (await res.json().catch(() => ({}))) as SettingsData & { error?: string };
      if (!res.ok) {
        toast.error(res.status === 400 && body.error ? body.error : 'We could not save this setting. Try again.');
        return;
      }
      setData(body);
      setForward(body.forwardNumber ?? '');
      setEditForward(false);
      toast(done(body));
    } catch {
      toast.error('We could not save this setting. Check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const saveName = async () => {
    const next = nameValue.trim();
    if (!next || next === savedName || saving) { if (!next) setName(savedName); return; }
    setSaving(true);
    try {
      const { error } = await createClient().auth.updateUser({ data: { full_name: next } });
      if (error) throw error;
      setName(next);
      toast('Name saved');
    } catch {
      toast.error('We could not save your name. Try again.');
    } finally {
      setSaving(false);
    }
  };

  // Calling hours are kept with the account; every call is checked against them on the server.
  const [picked, setPicked] = useState<CallingHours | null>(null);
  const hours = picked ?? readHours(session?.user?.user_metadata);
  const saveHours = async (next: CallingHours) => {
    if (next.to <= next.from) { toast.error('The end must be later than the start.'); return; }
    const before = hours;
    setPicked(next);
    const { error } = await createClient().auth.updateUser({ data: { calling_hours: next } });
    if (error) { setPicked(before); toast.error('We could not save your calling hours. Try again.'); return; }
    toast(`People are called from ${hoursText(next)}, their time`);
  };

  const [dnc, setDnc] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [dncText, setDncText] = useState('');
  const [dncBusy, setDncBusy] = useState(false);
  const loadDnc = useCallback(() => fetch('/api/v2/do-not-call', { credentials: 'same-origin' }).then((res) => (res.ok ? res.json() : null)).then((d: { count?: number } | null) => { if (typeof d?.count === 'number') setDnc(d.count); }).catch(() => undefined), []);
  useEffect(() => { void loadDnc(); }, [loadDnc]);
  const addDnc = async () => {
    const numbers = dncText.split(/[\n,;]+/).map((v) => v.trim()).filter(Boolean);
    if (numbers.length === 0) return;
    setDncBusy(true);
    try {
      const res = await fetch('/api/v2/do-not-call', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ numbers }) });
      const body = (await res.json().catch(() => ({}))) as { added?: number; unread?: number; error?: string };
      if (!res.ok) { toast.error(res.status === 400 && body.error ? body.error : 'We could not save this list. Try again.'); return; }
      setAdding(false); setDncText('');
      toast(`${body.added} ${body.added === 1 ? 'number is' : 'numbers are'} never called from now`, body.unread ? { description: `${body.unread} could not be read and ${body.unread === 1 ? 'was' : 'were'} left out.` } : undefined);
      void loadDnc();
    } catch { toast.error('We could not save this list. Check your connection and try again.'); } finally { setDncBusy(false); }
  };

  const forwardOn = Boolean(data?.forwardNumber);
  const off = !data || saving;
  const ring = data?.ringSeconds ?? 25;

  return (
    <div className="fit" style={{ overflowY: 'auto' }}>
      <PageHeader title="Settings" sub="">
        <span className="mute flex items-center gap-2 keep-wide"><Check size={16} color="var(--ok)" aria-hidden="true" />Changes save by themselves</span>
      </PageHeader>
      {failed && !data && <div className="py-4"><LoadError retry={() => void load()} /></div>}

      <SetPart title="You" text="Your name and sign-in.">
        <SetRow id="name" title="Name" text="Shown in your account.">
          <form onSubmit={(e) => { e.preventDefault(); void saveName(); }} className="set-wide">
            <input aria-labelledby="name-label" value={nameValue} maxLength={80} autoComplete="name" onChange={(e) => setName(e.target.value)} onBlur={() => void saveName()} className="field" style={{ width: '100%', minHeight: 40 }} />
          </form>
        </SetRow>
        <SetRow id="email" title="Email" text="You sign in with this."><span className="mute min-w-0 break-all">{email}</span></SetRow>
      </SetPart>

      <SetPart title="Your voice" text="What the other person hears.">
        <SetRow id="sound" title="Microphone and speaker" text="See that your microphone works, and pick what you talk and listen with.">
          <Pop label="Test my sound" width={360} triggerClass="btn btn-40" trigger={<><Headphones size={15} aria-hidden="true" />Test my sound</>}><SoundPanel /></Pop>
        </SetRow>
        <SetRow id="nc" title="Noise cancellation" text="Removes background noise before it reaches them. Applies from your next call.">
          <Switch id="nc" on={data?.noiseCancellation === true} disabled={off} onToggle={() => void save({ noiseCancellation: !data?.noiseCancellation }, (s) => (s.noiseCancellation ? 'Noise cancellation is on' : 'Noise cancellation is off'))} />
        </SetRow>
        <VoicemailMessage />
      </SetPart>

      <SetPart title="Who you can call" text="Checked before every call, one line or five.">
        <SetRow id="hours" title="Calling hours" text={hours.from === LEGAL_HOURS.from && hours.to === LEGAL_HOURS.to ? 'On the clock of the person you call. This is the longest day US federal rules allow; some states allow less.' : 'On the clock of the person you call. People outside these hours wait on your list.'}>
          <div className="set-pair">
            <Select label="Call from" value={String(hours.from)} className="btn-40 w-[104px]" onChange={(v) => void saveHours({ from: Number(v), to: hours.to })} options={Array.from({ length: hours.to - LEGAL_HOURS.from }, (_, i) => ({ value: String(LEGAL_HOURS.from + i), label: hourText(LEGAL_HOURS.from + i) }))} />
            <span className="mute">to</span>
            <Select label="Call until" value={String(hours.to)} className="btn-40 w-[104px]" onChange={(v) => void saveHours({ from: hours.from, to: Number(v) })} options={Array.from({ length: LEGAL_HOURS.to - hours.from }, (_, i) => ({ value: String(hours.from + 1 + i), label: hourText(hours.from + 1 + i) }))} />
          </div>
        </SetRow>
        <SetRow id="dnc" title="Do not call" text={dnc === null ? 'People who must never be called.' : dnc === 0 ? 'Nobody yet. Pick "Do not call" after a call, or add numbers here.' : <>{dnc.toLocaleString()} {dnc === 1 ? 'person is' : 'people are'} never called. <Link href="/v2/leads?status=dnc" className="link">See them</Link></>}>
          <Pop label="Add numbers to your do-not-call list" triggerClass="btn btn-40" trigger="Add numbers" width={340} focusId="dnc-numbers" open={adding} onOpenChange={setAdding}>
            <form className="dnc-form" onSubmit={(e) => { e.preventDefault(); void addDnc(); }}>
              <label htmlFor="dnc-numbers">Numbers never to call, one on each line</label>
              <textarea id="dnc-numbers" className="field" rows={5} value={dncText} onChange={(e) => setDncText(e.target.value)} placeholder={'+1 415 555 0100\n+1 212 555 0119'} />
              <button type="submit" className="btn btn-primary" disabled={dncBusy || !dncText.trim()}>{dncBusy ? 'Saving…' : 'Never call these'}</button>
            </form>
          </Pop>
        </SetRow>
      </SetPart>

      <SetPart title="Incoming calls" text="What happens when someone calls you.">
        {alerts.permission !== 'unsupported' && (
          <SetRow id="alerts" title="Tell me when I am in another tab" text={alerts.permission === 'denied' ? 'Your browser blocks this. Click the icon beside the address, then allow notifications.' : 'A notification from your browser while someone is calling.'}>
            {alerts.permission === 'default' ? <button type="button" className="btn btn-40" onClick={() => void alerts.ask().then((p) => { if (p === 'granted') toast('Call notifications are on'); })}>Turn on</button> : <span className="mute">{alerts.permission === 'granted' ? 'On' : 'Blocked'}</span>}
          </SetRow>
        )}
        <SetRow id="ring" title="Ring here first" text="Then the call moves on.">
          <Select
            label="How long a call rings here" value={String(ring)} disabled={off} className="btn-40 w-[190px]"
            onChange={(v) => void save({ ringSeconds: Number(v) }, (s) => `Calls now ring for ${s.ringSeconds} seconds`)}
            options={[...new Set([15, 20, 25, 30, 35, 40, 45, 50, 60, ring])].sort((x, y) => x - y).map((n) => ({ value: String(n), label: `For ${n} seconds` }))}
          />
        </SetRow>
        <SetRow id="forward" title="Then ring my phone" text={forwardOn && !editForward ? <PhoneNumber value={data?.forwardNumber ?? ''} /> : 'When the app is closed or nobody answers here. Charged like a call you make to that number.'}>
          {forwardOn && !editForward ? (
            <div className="flex items-center gap-4"><button type="button" className="btn btn-40" onClick={() => setEditForward(true)}>Change</button><Switch id="forward" on disabled={off} onToggle={() => void save({ forwardNumber: null }, () => 'Forwarding is off. Missed calls go to voicemail.')} /></div>
          ) : (
            <form className="set-wide flex gap-2" onSubmit={(e) => { e.preventDefault(); if (forward.trim()) void save({ forwardNumber: forward.trim() }, () => 'Forwarding is on'); }}>
              <input type="tel" inputMode="tel" autoComplete="tel" aria-label="Phone number, with country code" value={forward} disabled={!data} onChange={(e) => setForward(e.target.value)} placeholder="+1 555 123 4567" className="field num min-w-0 flex-1" style={{ minHeight: 40 }} />
              <button type="submit" className="btn btn-40" disabled={off || !forward.trim() || forward.trim() === data?.forwardNumber}>{forwardOn ? 'Save' : 'Turn on'}</button>
              {editForward && <button type="button" className="btn btn-40 btn-ghost" onClick={() => { setEditForward(false); setForward(data?.forwardNumber ?? ''); }}>Cancel</button>}
            </form>
          )}
        </SetRow>
        <SetRow id="vm" title={data?.receptionist?.on ? 'Then your receptionist answers' : 'Then take a voicemail'} text={data?.receptionist?.on ? 'It takes a message, which lands in your Inbox as text. Calls you decline go here too.' : 'It lands in your Inbox. Calls you decline go here too.'}>
          {data?.receptionist ? <Link href="/v2/receptionist" className="btn btn-40 no-underline">{data.receptionist.on ? 'Change' : 'Use a receptionist'}</Link> : <span className="mute">Always on</span>}
        </SetRow>
      </SetPart>

      <SetPart title="Recording" text="Calls over 30 seconds are kept.">
        <SetRow id="rec" title="Record calls" text="Listen again in Calls.">
          <Switch id="rec" on={data?.recordCalls === true} disabled={off} onToggle={() => void save({ recordCalls: !data?.recordCalls }, (s) => (s.recordCalls ? 'Recording is on from your next call' : 'Recording is off'))} />
        </SetRow>
        {data?.recordCalls && data.recordingNotice !== null && (
          <SetRow id="notice" title="Tell people they are recorded" text={`${NOTICE.find((n) => n.value === data.recordingNotice)?.text} Recording laws differ by place; check what applies to you.`}>
            <Select label="Tell people they are recorded" value={data.recordingNotice} disabled={off} className="btn-40 w-[190px]" onChange={(v) => void save({ recordingNotice: v as Notice }, () => 'Saved')} options={NOTICE.map(({ value, label }) => ({ value, label }))} />
          </SetRow>
        )}
      </SetPart>
    </div>
  );
}
