'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Headphones } from 'lucide-react';
import { toast } from 'sonner';
import { VoicemailMessage } from '@/components/v2/voicemail-message';
import { LoadError, PageHeader } from '@/components/v2/ui';
import { Pop, Select } from '@/components/v2/controls';
import { SoundPanel } from '@/components/v2/sound-panel';
import { useCallAlerts } from '@/components/v2/call-alert';
import { SetPart, SetRow, Switch } from '@/components/v2/set';
import { PhoneNumber } from '@/components/v2/phone-number';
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
type Patch = Partial<SettingsData> & { receptionistOn?: boolean; receptionistBusiness?: string; receptionistNotes?: string };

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
  const [desk, setDesk] = useState({ business: '', notes: '' });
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
      setDesk({ business: loaded.receptionist?.business ?? '', notes: loaded.receptionist?.notes ?? '' });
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
        {!data?.receptionist?.on && <SetRow id="vm" title="Then take a voicemail" text="It lands in your Inbox. Calls you decline go here too."><span className="mute">Always on</span></SetRow>}
        {data?.receptionist && (
          <>
            <SetRow id="desk" title={data.receptionist.on ? 'Then the receptionist answers' : 'Let a receptionist answer instead'} text="An automated assistant says who it is, asks the caller's name, why they called and when to call back. The message lands in your Inbox as text. English only for now.">
              <Switch id="desk" on={data.receptionist.on} disabled={off} onToggle={() => void save({ receptionistOn: !data.receptionist?.on, receptionistBusiness: desk.business }, (s) => (s.receptionist?.on ? 'The receptionist answers your missed calls from now' : 'The receptionist is off. Missed calls go to voicemail.'))} />
            </SetRow>
            <SetRow id="desk-name" title="Business name" text={`Callers hear: "Thanks for calling ${desk.business.trim() || 'your business'}."`}>
              <form className="set-wide flex gap-2" onSubmit={(e) => { e.preventDefault(); void save({ receptionistBusiness: desk.business }, () => 'Saved'); }}>
                <input aria-labelledby="desk-name-label" value={desk.business} maxLength={80} disabled={!data} onChange={(e) => setDesk({ ...desk, business: e.target.value })} placeholder="Northwind Dental" className="field min-w-0 flex-1" style={{ minHeight: 40 }} />
                <button type="submit" className="btn btn-40" disabled={off || desk.business.trim() === data.receptionist.business}>Save</button>
              </form>
            </SetRow>
            <SetRow id="desk-notes" title="What it may tell callers" text="Opening hours, your address, what you do. It answers simple questions from this and takes a message for the rest. It never quotes prices or books times.">
              <form className="set-wide flex flex-col items-end gap-2" onSubmit={(e) => { e.preventDefault(); void save({ receptionistNotes: desk.notes }, () => 'Saved'); }}>
                <textarea aria-labelledby="desk-notes-label" value={desk.notes} maxLength={1500} rows={4} disabled={!data} onChange={(e) => setDesk({ ...desk, notes: e.target.value })} placeholder="We are open Monday to Friday, 9 to 5 Pacific. We are at 1 Main Street, Portland." className="field w-full" style={{ padding: '10px 12px' }} />
                <button type="submit" className="btn btn-40" disabled={off || desk.notes.trim() === data.receptionist.notes.trim()}>Save</button>
              </form>
            </SetRow>
          </>
        )}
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
