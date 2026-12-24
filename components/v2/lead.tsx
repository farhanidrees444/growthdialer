'use client';

import { useMemo, useState } from 'react';
import { Check, MessageSquare, Phone, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { isDeskMessage } from '@/lib/v2/receptionist';
import { Avatar, Drawer, RESULT_STYLE, Tabs, dispositionLabel } from '@/components/v2/ui';
import { Select } from '@/components/v2/controls';
import { Flag } from '@/components/v2/phone-number';
import type { CallItem } from '@/components/v2/use-calls';
import { STATUS, listName } from '@/components/v2/lead-words';
import { LeadTimeline } from '@/components/v2/timeline';
import { useFlash } from '@/components/v2/flash';
import { joinNotes, splitNotes } from '@/lib/v2/timeline';
import { phoneInfo, timeThere } from '@/lib/v2/phone-info';

export interface LeadLite { id: string; name: string | null; company: string | null; title: string | null; phone: string | null; status: string; email?: string | null; notes?: string | null; callbackAt?: string | null; list?: string | null }

export { STATUS, listName };
export const SET_STATUS: Array<[string, string]> = [
  ['new', 'New'], ['contacted', 'Contacted'], ['interested', 'Interested'], ['callback', 'Call back'],
  ['meeting_booked', 'Meeting booked'], ['not_interested', 'Not interested'], ['do_not_call', 'Do not call'],
];
const LOOK: Record<string, string> = {
  contacted: 'blue', connected: 'blue', interested: 'green', callback: 'amber', meeting_booked: 'solid', not_interested: 'grey', dnc: 'red', do_not_call: 'red', done: 'grey', wrong_number: 'grey', invalid_phone: 'red', tried: 'grey',
};
export const editable = (s: string) => (s === 'queued' ? 'new' : s === 'connected' ? 'contacted' : s === 'dnc' ? 'do_not_call' : s);
export const canCall = (l: { phone: string | null; status: string }) => /^\+\d{8,15}$/.test(l.phone ?? '') && l.status !== 'dnc' && l.status !== 'do_not_call';

/** New is the usual state, so it stays plain; a color means that something happened. */
export function StatusTag({ status }: { status: string }) {
  if (!STATUS[status] || STATUS[status] === 'New') return <span className="mute">New</span>;
  return <span className={`tag tag-${LOOK[status] ?? 'violet'}`}>{STATUS[status]}</span>;
}

const RESULT_DOT: Record<string, string> = {
  connected: 'var(--ok)', interested: 'var(--ok)', meeting_booked: 'var(--violet)', callback: 'var(--wait)', voicemail: 'var(--wait)',
  missed: 'var(--bad)', dnc: 'var(--bad)', got_voicemail: 'var(--wait)', message_taken: 'var(--violet)',
};
/** What to show for a call: the result you chose, or what happened. A voicemail someone left for you is not one you left. */
export const resultOf = (c: { direction?: string; result: string; disposition: string | null; transcript?: string | null }) =>
  (isDeskMessage(c.transcript) ? 'message_taken' : c.direction === 'incoming' && c.result === 'voicemail' ? 'got_voicemail' : c.disposition && c.disposition !== 'missed' ? c.disposition : c.result);

/** A coloured dot and the words for how a call went. Takes a result or a saved outcome. */
export function Result({ value, note }: { value: string | null; note?: string }) {
  if (!value) return <span className="mute">Not called yet</span>;
  return (
    <span className="result">
      <i style={{ background: RESULT_DOT[value] ?? '#8a8a98' }} aria-hidden="true" />
      {dispositionLabel(value) ?? RESULT_STYLE[value]?.label ?? value.replace(/_/g, ' ')}
      {note && <span className="mute">{note}</span>}
    </span>
  );
}

const digits = (v: string | null | undefined) => (v ?? '').replace(/\D/g, '');
export const callsWith = (calls: CallItem[] | null, phone: string | null | undefined) =>
  (calls ?? []).filter((c) => digits(c.number) && digits(c.number) === digits(phone));

export async function sendLead(method: 'PATCH' | 'POST', body: unknown): Promise<{ ok: boolean; error?: string; affected?: number; kept?: number }> {
  try {
    const res = await fetch('/api/v2/leads', { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = (await res.json().catch(() => ({}))) as { error?: string; affected?: number; kept?: number };
    return res.ok ? { ok: true, affected: json.affected, kept: json.kept } : { ok: false, error: json.error ?? 'That did not work. Try again.' };
  } catch {
    return { ok: false, error: 'No connection. Check your internet and try again.' };
  }
}

/** One person: who they are on the left, everything that happened with them on the right. A phone shows one at a time. */
export function LeadDrawer({ lead, onClose, onSaved, onDelete, onCall }: {
  lead: LeadLite | null; onClose: () => void; onSaved: () => void; onDelete: (id: string) => Promise<void>;
  /** When given, the Call button calls at once. Otherwise it opens the Dialer with this lead. */
  onCall?: (lead: LeadLite) => void;
}) {
  const info = phoneInfo(lead?.phone);
  const time = timeThere(info.timeZone);
  const sub = [lead?.company, info.place, time && `${time} there`].filter(Boolean).join(', ');
  return (
    <Drawer wide open={Boolean(lead)} onClose={onClose} title={lead?.name ?? info.text ?? ''} sub={sub || undefined} avatar={lead ? <Avatar name={lead.name} size={48} /> : undefined}>
      {lead && <LeadForm key={lead.id} lead={lead} onSaved={onSaved} onDelete={onDelete} onCall={onCall} />}
    </Drawer>
  );
}

function LeadForm({ lead, onSaved, onDelete, onCall }: { lead: LeadLite; onSaved: () => void; onDelete: (id: string) => Promise<void>; onCall?: (lead: LeadLite) => void }) {
  // Only a phone has room for one of the two at a time.
  const [tab, setTab] = useState<'time' | 'details'>('time');
  const saved = useMemo(() => splitNotes(lead.notes), [lead.notes]);
  const [name, setName] = useState(lead.name ?? '');
  const [company, setCompany] = useState(lead.company ?? '');
  const [title, setTitle] = useState(lead.title ?? '');
  const shownPhone = phoneInfo(lead.phone).text;
  const [phone, setPhone] = useState(shownPhone);
  const [email, setEmail] = useState(lead.email ?? '');
  const [notes, setNotes] = useState(saved.own);
  const [status, setStatus] = useState(editable(lead.status));
  const [saving, setSaving] = useState(false);
  const [done, flash] = useFlash();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState('');
  const [lifting, setLifting] = useState(false);
  const protectedNow = editable(lead.status) === 'do_not_call' && status !== 'do_not_call';
  const changed = name !== (lead.name ?? '') || company !== (lead.company ?? '') || title !== (lead.title ?? '') || phone !== shownPhone || email !== (lead.email ?? '') || notes.trim() !== saved.own || status !== editable(lead.status);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (protectedNow && !lifting) { setLifting(true); setError('This person asked not to be called. Save again only if they told you calling is fine now.'); return; }
    setSaving(true); setError('');
    const body: Record<string, unknown> = { id: lead.id, name, company, title };
    if (phone.trim() !== shownPhone) body.phone = phone;
    if (email !== (lead.email ?? '')) body.email = email;
    if (notes.trim() !== saved.own) body.notes = joinNotes(notes, saved.logged);
    if (status !== editable(lead.status) && SET_STATUS.some(([value]) => value === status)) { body.status = status; if (protectedNow) body.allowCalls = true; }
    const result = await sendLead('PATCH', body);
    setSaving(false);
    if (result.ok) { flash(); setLifting(false); onSaved(); } else setError(result.error ?? '');
  };
  const callText = <><Phone size={16} aria-hidden="true" />Call {phoneInfo(lead.phone).text}</>;

  return (
    <div className="lead-panel" data-tab={tab}>
      <div className="lead-top">
        {!canCall(lead) ? <div className="mute">{lead.phone ? (/^\+\d{8,15}$/.test(lead.phone) ? 'This person asked not to be called.' : 'This number cannot be called. Write it with + and the country code.') : 'Add a phone number to call them.'}</div>
          : (
            <div className="flex gap-2">
              {onCall ? <button type="button" className="btn btn-primary btn-wide" onClick={() => onCall(lead)}>{callText}</button>
                : <Link href={`/v2/dialer?lead=${lead.id}`} className="btn btn-primary btn-wide no-underline">{callText}</Link>}
              {/^\+\d{8,15}$/.test(lead.phone ?? '') && <Link href="/v2/texts" className="btn no-underline" onClick={() => { try { sessionStorage.setItem('gd_v2_text_number', lead.phone ?? ''); } catch { /* Texts opens empty */ } }}><MessageSquare size={16} aria-hidden="true" />Text</Link>}
            </div>
          )}
      </div>
      <div className="lead-tabs"><Tabs label="About this person" value={tab} onChange={setTab} options={[{ value: 'time', label: 'History' }, { value: 'details', label: 'Details' }]} /></div>
      <form onSubmit={save} className="lead-form">
      <div className="lead-part">
        <div className="lead-grid">
          <label className="formrow">Name<input autoFocus={!lead.name} value={name} onChange={(e) => setName(e.target.value)} className="field" /></label>
          <label className="formrow">Company<input value={company} onChange={(e) => setCompany(e.target.value)} className="field" /></label>
          <label className="formrow">Title<input value={title} onChange={(e) => setTitle(e.target.value)} className="field" /></label>
          <label className="formrow">Phone
            <span className="field phone-field"><Flag code={phoneInfo(phone === shownPhone ? lead.phone : phone.replace(/[\s().-]/g, '')).country} /><input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" className="num" /></span>
          </label>
        </div>
        <div className="formrow">Status
          <Select label="Status" value={status} onChange={(v) => { setStatus(v); setLifting(false); setError(''); }} className="btn-wide" options={(SET_STATUS.some(([v]) => v === status) ? SET_STATUS : [[status, STATUS[status] ?? 'New'] as [string, string], ...SET_STATUS]).map(([value, label]) => ({ value, label }))} />
        </div>
        {lead.email !== undefined && <label className="formrow">Email<input value={email} type="email" onChange={(e) => setEmail(e.target.value)} className="field" /></label>}
        {lead.notes !== undefined && <label className="formrow">About them<textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="field" rows={notes ? 4 : 2} maxLength={5000} placeholder="What to remember every time you talk" /></label>}
        {(lead.callbackAt || lead.list) && <p className="mute m-0 text-[13px]">{lead.callbackAt && lead.status === 'callback' ? `Call back on ${new Date(lead.callbackAt).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}. ` : ''}{lead.list ? `List: ${listName(lead.list)}` : ''}</p>}
        {error && <div role="alert" className="text-[13px] text-[var(--bad)]">{error}</div>}
      </div>
      <div className="lead-foot">
        {asking ? (
          <>
            <span className="w-full">Delete this lead? Its calls stay in Calls.</span>
            <button type="button" className="btn btn-end" disabled={saving} onClick={() => { setSaving(true); void onDelete(lead.id).finally(() => setSaving(false)); }}>Delete</button>
            <button type="button" className="btn" onClick={() => setAsking(false)}>Keep</button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-ghost btn-danger-text" onClick={() => setAsking(true)}><Trash2 size={15} aria-hidden="true" />Delete</button>
            <span className="flex-1" />
            <button type="submit" className={`btn ${changed ? 'btn-primary' : ''}`} disabled={saving || !changed}>{saving ? 'Saving…' : done && !changed ? <><Check size={15} color="var(--ok)" aria-hidden="true" />Saved</> : lifting ? 'Yes, save' : 'Save changes'}</button>
          </>
        )}
      </div>
      </form>
      <section className="lead-time" aria-label="History"><h3>History</h3><LeadTimeline leadId={lead.id} number={lead.phone} write /></section>
    </div>
  );
}

/** A lead's name. Without one, the place says more than 700 rows of "Add name"; the action shows on hover. */
export function LeadName({ name, place }: { name: string | null | undefined; place?: string | null }) {
  if (name) return <b>{name}</b>;
  return <span className="anon"><span className="anon-none">No name{place ? <span className="anon-place">, {place}</span> : null}</span><span className="anon-add link">Add name</span></span>;
}
