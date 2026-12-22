'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Phone, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, Badge, Drawer, LoadError, PageHeader, RESULT_STYLE, SearchField, ago, dayTime, type Tone } from '@/components/v2/ui';
import { ListPage, NextStep } from '@/components/v2/templates';
import { useCalls } from '@/components/v2/use-calls';
import { isTyping, keysBlocked } from '@/components/v2/nav-context';
import { formatDuration } from '@/lib/v2/call-view';

interface Lead {
  id: string; name: string | null; company: string | null; title: string | null; phone: string | null;
  status: string; callbackAt: string | null; calls: number; lastCallAt: string | null; lastCallAnswered: boolean;
}
interface LeadsData { leads: Lead[]; total: number; page: number; pageSize: number }

const STATUS: Record<string, string> = {
  new: 'New', queued: 'New', contacted: 'Contacted', connected: 'Contacted', interested: 'Interested', callback: 'Call back',
  meeting_booked: 'Meeting booked', not_interested: 'Not interested', dnc: 'Do not call', do_not_call: 'Do not call', done: 'Done',
};
const STATUS_TONE: Record<string, Tone> = {
  contacted: 'accent', connected: 'accent', interested: 'ok', meeting_booked: 'ok', callback: 'wait',
  not_interested: 'bad', dnc: 'bad', do_not_call: 'bad',
};
const FILTERS: Array<[string, string]> = [
  ['', 'All statuses'], ['new', 'New'], ['contacted', 'Contacted'], ['interested', 'Interested'], ['callback', 'Call back'],
  ['meeting_booked', 'Meeting booked'], ['not_interested', 'Not interested'], ['dnc', 'Do not call'],
];
const SET_STATUS: Array<[string, string]> = [
  ['new', 'New'], ['contacted', 'Contacted'], ['interested', 'Interested'], ['callback', 'Call back'],
  ['meeting_booked', 'Meeting booked'], ['not_interested', 'Not interested'], ['do_not_call', 'Do not call'],
];
const SORTS: Array<[string, string]> = [
  ['newest', 'Newest first'], ['oldest', 'Oldest first'], ['name_az', 'Name A to Z'], ['name_za', 'Name Z to A'], ['company_az', 'Company A to Z'],
];
const editable = (s: string) => (s === 'queued' ? 'new' : s === 'connected' ? 'contacted' : s === 'dnc' ? 'do_not_call' : s);
const canCall = (l: Lead) => Boolean(l.phone) && l.status !== 'dnc' && l.status !== 'do_not_call';

async function send(method: 'PATCH' | 'POST', body: unknown): Promise<{ ok: boolean; error?: string; affected?: number }> {
  try {
    const res = await fetch('/api/v2/leads', { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = (await res.json().catch(() => ({}))) as { error?: string; affected?: number };
    return res.ok ? { ok: true, affected: json.affected } : { ok: false, error: json.error ?? 'That did not work. Try again.' };
  } catch {
    return { ok: false, error: 'No connection. Check your internet and try again.' };
  }
}

export default function LeadsPage() {
  const router = useRouter();
  const [data, setData] = useState<LeadsData | null>(null);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(0);
  const [input, setInput] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('newest');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [cursor, setCursor] = useState(0);
  const [confirm, setConfirm] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => { setQ(input.trim()); setPage(0); }, 300);
    return () => window.clearTimeout(timer);
  }, [input]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/v2/leads?page=${page}&q=${encodeURIComponent(q)}&status=${status}&sort=${sort}`, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      setData((await res.json()) as LeadsData);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [page, q, status, sort]);

  useEffect(() => { queueMicrotask(() => void load()); }, [load]);
  useEffect(() => { queueMicrotask(() => { setPicked(new Set()); setCursor(0); }); }, [page, q, status, sort]);

  const leads = useMemo(() => data?.leads ?? [], [data]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const allPicked = leads.length > 0 && leads.every((l) => picked.has(l.id));
  const filtered = Boolean(q || status);
  const open = openId ? leads.find((l) => l.id === openId) ?? null : null;

  const toggle = (id: string) => setPicked((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const sortBy = (az: string, za: string) => { setSort((s) => (s === az ? za : az)); setPage(0); };
  const arrow = (az: string, za: string) => (sort === az ? <ArrowUp size={13} aria-hidden="true" /> : sort === za ? <ArrowDown size={13} aria-hidden="true" /> : null);

  const removeLeads = async (ids: string[]) => {
    setBusy(true);
    const result = await send('POST', { action: 'delete', ids });
    setBusy(false);
    setConfirm(null);
    if (!result.ok) { toast.error(result.error); return; }
    setPicked(new Set());
    setOpenId(null);
    const n = result.affected ?? ids.length;
    toast(`${n} ${n === 1 ? 'lead' : 'leads'} deleted`, {
      action: { label: 'Undo', onClick: () => { void send('POST', { action: 'restore', ids }).then((r) => { if (r.ok) toast('Restored'); else toast.error(r.error); void load(); }); } },
    });
    void load();
  };
  const setStatusFor = async (ids: string[], value: string) => {
    setBusy(true);
    const result = await send('POST', { action: 'status', status: value, ids });
    setBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    setPicked(new Set());
    const n = result.affected ?? ids.length;
    toast(`${n} ${n === 1 ? 'lead' : 'leads'} set to ${STATUS[value]}`);
    void load();
  };

  // Keys: / search, J and K move, Enter opens, C calls, X selects.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || keysBlocked() || openId) return;
      const k = e.key.toLowerCase();
      const lead = leads[cursor];
      if (k === '/') { e.preventDefault(); document.getElementById('lead-search')?.focus(); }
      else if (k === 'j' || k === 'arrowdown') { e.preventDefault(); setCursor((c) => Math.min(leads.length - 1, c + 1)); }
      else if (k === 'k' || k === 'arrowup') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
      else if (k === 'enter' && lead) { e.preventDefault(); setOpenId(lead.id); }
      else if (k === 'x' && lead) { e.preventDefault(); toggle(lead.id); }
      else if (k === 'c' && lead && canCall(lead)) { e.preventDefault(); router.push(`/v2/dialer?lead=${lead.id}`); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [leads, cursor, openId, router]);
  useEffect(() => { document.querySelector('[data-cursor=true]')?.scrollIntoView({ block: 'nearest' }); }, [cursor]);

  const header = (
    <PageHeader title="People" sub={data ? `${data.total.toLocaleString()} ${data.total === 1 ? 'lead' : 'leads'}${filtered ? ' match' : ''}` : ''}>
      <Link href="/v2/leads/import" className="btn no-underline"><Upload size={15} aria-hidden="true" />Import</Link>
      <Link href="/v2/dialer" className="btn btn-primary no-underline"><Phone size={15} aria-hidden="true" />Start dialing</Link>
    </PageHeader>
  );

  const toolbar = (
    <>
      <SearchField id="lead-search" label="Search leads" value={input} onChange={setInput} placeholder="Search name, company or number" />
      <label className="sr-only" htmlFor="lead-status">Filter by status</label>
      <select id="lead-status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }} className="field">
        {FILTERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <label className="sr-only" htmlFor="lead-sort">Sort leads</label>
      <select id="lead-sort" value={sort} onChange={(e) => { setSort(e.target.value); setPage(0); }} className="field">
        {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      {filtered && <button type="button" className="btn btn-ghost" onClick={() => { setInput(''); setStatus(''); setPage(0); }}>Clear</button>}
    </>
  );

  const footer = confirm ? (
    <>
      <span className="min-w-0 flex-1 basis-56">Delete {confirm.length} {confirm.length === 1 ? 'lead' : 'leads'}? Their calls stay in Calls.</span>
      <button type="button" className="btn btn-end" disabled={busy} onClick={() => void removeLeads(confirm)}>{busy ? 'Deleting…' : 'Delete'}</button>
      <button type="button" className="btn" disabled={busy} onClick={() => setConfirm(null)}>Keep</button>
    </>
  ) : picked.size > 0 ? (
    <>
      <span className="font-semibold">{picked.size} selected</span>
      <label className="sr-only" htmlFor="bulk-status">Change status of selected leads</label>
      <select id="bulk-status" value="" disabled={busy} onChange={(e) => { if (e.target.value) void setStatusFor([...picked], e.target.value); }} className="field">
        <option value="">Set status</option>
        {SET_STATUS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <button type="button" className="btn btn-danger-text" disabled={busy} onClick={() => setConfirm([...picked])}><Trash2 size={15} aria-hidden="true" />Delete</button>
      <button type="button" className="btn btn-ghost" onClick={() => setPicked(new Set())}>Clear</button>
    </>
  ) : data && pages > 1 ? (
    <>
      <span className="num flex-1 text-[var(--mute)]">Page {page + 1} of {pages}</span>
      <button type="button" className="btn" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Previous</button>
      <button type="button" className="btn" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>Next</button>
    </>
  ) : undefined;

  return (
    <ListPage header={header} toolbar={toolbar} footer={footer}>
      {failed && !data ? <div className="bleed-pad py-4"><LoadError retry={() => void load()} /></div> : (
        <>
          <div className="grow-row grow-head people-cols" role="row">
            <input type="checkbox" className="check" aria-label="Select every lead on this page" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(leads.map((l) => l.id)))} />
            <button type="button" onClick={() => sortBy('name_az', 'name_za')}>Name {arrow('name_az', 'name_za')}</button>
            <button type="button" className="c-company" onClick={() => sortBy('company_az', 'newest')}>Company {arrow('company_az', '')}</button>
            <span className="c-phone">Phone</span>
            <span className="c-status">Status</span>
            <span className="c-last">Last call</span>
            <span />
          </div>

          {!data ? Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="grow-row people-cols"><span /><span className="skel" style={{ height: 14, width: `${50 + (i % 3) * 15}%` }} /><span className="skel c-company" style={{ height: 14, width: '60%' }} /><span className="skel c-phone" style={{ height: 14, width: '80%' }} /><span className="skel" style={{ height: 14, width: '70%' }} /><span className="c-last" /><span /></div>
          )) : leads.length === 0 ? (
            <div className="bleed-pad">
              {filtered
                ? <NextStep text="No lead matches. Try another name, number or status."><button type="button" className="btn" onClick={() => { setInput(''); setStatus(''); }}>Clear filters</button></NextStep>
                : <NextStep text="No leads yet. Upload a spreadsheet; the only column you need is the phone number."><Link href="/v2/leads/import" className="btn btn-primary no-underline">Import leads</Link></NextStep>}
            </div>
          ) : leads.map((l, i) => (
            <div
              key={l.id} role="row" tabIndex={-1}
              className="grow-row grow-item people-cols"
              data-on={picked.has(l.id)} data-cursor={i === cursor}
              onClick={() => { setCursor(i); setOpenId(l.id); }}
            >
              <input type="checkbox" className="check" aria-label={`Select ${l.name ?? l.phone ?? 'lead'}`} checked={picked.has(l.id)} onClick={(e) => e.stopPropagation()} onChange={() => toggle(l.id)} />
              <div className="flex min-w-0 items-center gap-3 py-2">
                <Avatar name={l.name} />
                <div className="min-w-0">
                  <div className="cell font-semibold">{l.name ?? l.phone ?? 'No name'}</div>
                  {(l.title || !l.name) && <div className="cell c-sub text-[13px] text-[var(--mute)]">{l.title ?? 'No name yet'}</div>}
                  <div className="cell c-phone-status text-[13px] text-[var(--mute)]">{STATUS[l.status] ?? 'New'}{l.lastCallAt ? `, called ${ago(l.lastCallAt).toLowerCase()}` : ''}</div>
                </div>
              </div>
              <div className="cell c-company text-[var(--mute)]">{l.company ?? ''}</div>
              <div className="cell c-phone num">{l.name ? l.phone : ''}</div>
              <div className="c-status"><Badge tone={STATUS_TONE[l.status] ?? 'mute'}>{STATUS[l.status] ?? 'New'}</Badge></div>
              <div className="cell c-last text-[13px] text-[var(--mute)]">
                {l.lastCallAt ? `${l.lastCallAnswered ? 'Connected' : 'No answer'}, ${ago(l.lastCallAt).toLowerCase()}` : 'Not called yet'}
              </div>
              <div className="flex justify-end">
                {canCall(l) && (
                  <Link href={`/v2/dialer?lead=${l.id}`} className="btn btn-icon no-underline" aria-label={`Call ${l.name ?? l.phone}`} title="Call" onClick={(e) => e.stopPropagation()}>
                    <Phone size={15} aria-hidden="true" />
                  </Link>
                )}
              </div>
            </div>
          ))}
        </>
      )}

      <Drawer open={Boolean(open)} onClose={() => setOpenId(null)} title={open?.name ?? open?.phone ?? ''} sub={open ? [open.title, open.company].filter(Boolean).join(', ') || (open.name ? open.phone : 'No name yet') : undefined}>
        {open && (
          <LeadDetail
            key={open.id} lead={open}
            saved={() => { toast('Saved'); void load(); }}
            askDelete={() => setConfirm([open.id])}
            confirming={Boolean(confirm)} busy={busy}
            doDelete={() => void removeLeads([open.id])} cancelDelete={() => setConfirm(null)}
          />
        )}
      </Drawer>
    </ListPage>
  );
}

/** Everything about one person: call them, edit them, see what happened before. */
function LeadDetail({ lead, saved, askDelete, confirming, busy, doDelete, cancelDelete }: {
  lead: Lead; saved: () => void; askDelete: () => void; confirming: boolean; busy: boolean; doDelete: () => void; cancelDelete: () => void;
}) {
  const { calls } = useCalls(14);
  const [name, setName] = useState(lead.name ?? '');
  const [company, setCompany] = useState(lead.company ?? '');
  const [title, setTitle] = useState(lead.title ?? '');
  const [phone, setPhone] = useState(lead.phone ?? '');
  const [status, setStatus] = useState(editable(lead.status));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const changed = name !== (lead.name ?? '') || company !== (lead.company ?? '') || title !== (lead.title ?? '') || phone !== (lead.phone ?? '') || status !== editable(lead.status);
  const digits = (v: string | null) => (v ?? '').replace(/\D/g, '');
  const history = (calls ?? []).filter((c) => digits(c.number) && digits(c.number) === digits(lead.phone)).slice(0, 6);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setError('');
    const body: Record<string, unknown> = { id: lead.id, name, company, title };
    if (phone.trim() !== (lead.phone ?? '')) body.phone = phone;
    if (SET_STATUS.some(([value]) => value === status)) body.status = status;
    const result = await send('PATCH', body);
    setSaving(false);
    if (result.ok) saved(); else setError(result.error ?? '');
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        {canCall(lead)
          ? <Link href={`/v2/dialer?lead=${lead.id}`} className="btn btn-primary no-underline"><Phone size={15} aria-hidden="true" />Call</Link>
          : <Badge tone="bad">Do not call</Badge>}
        <Badge tone={STATUS_TONE[lead.status] ?? 'mute'}>{STATUS[lead.status] ?? 'New'}</Badge>
      </div>

      <form onSubmit={save} className="flex flex-col gap-3">
        <label className="formrow">Name<input autoFocus={!lead.name} value={name} onChange={(e) => setName(e.target.value)} className="field" /></label>
        <label className="formrow">Company<input value={company} onChange={(e) => setCompany(e.target.value)} className="field" /></label>
        <label className="formrow">Job title<input value={title} onChange={(e) => setTitle(e.target.value)} className="field" /></label>
        <label className="formrow">Phone, with country code<input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" className="field num" /></label>
        <label className="formrow">Status
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="field">
            {!SET_STATUS.some(([value]) => value === status) && <option value={status}>{STATUS[status] ?? 'New'}</option>}
            {SET_STATUS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {error && <div role="alert" className="text-[13px] text-[var(--bad)]">{error}</div>}
        <button type="submit" className="btn w-fit" disabled={saving || !changed}>{saving ? 'Saving…' : 'Save changes'}</button>
      </form>

      <div>
        <div className="pb-1 text-sm font-semibold">Calls in the last 14 days</div>
        {!calls ? <span className="skel" style={{ height: 14, width: '60%' }} /> : history.length === 0
          ? <div className="border-t border-[var(--line)] py-3 text-[var(--mute)]">No calls with this number yet.</div>
          : history.map((c) => (
              <div key={c.id} className="lrow" style={{ minHeight: 40 }}>
                <div className="grow">{c.direction === 'incoming' ? 'Incoming' : 'Outgoing'}, {RESULT_STYLE[c.result].label.toLowerCase()}{c.result === 'connected' ? `, ${formatDuration(c.seconds)}` : ''}</div>
                <div className="num text-[13px] text-[var(--mute)]">{dayTime(c.at)}</div>
              </div>
            ))}
      </div>

      <div className="border-t border-[var(--line)] pt-4">
        {confirming ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 flex-1 basis-40 text-[13px]">Delete this lead? Its calls stay in Calls.</span>
            <button type="button" className="btn btn-end" disabled={busy} onClick={doDelete}>{busy ? 'Deleting…' : 'Delete'}</button>
            <button type="button" className="btn" disabled={busy} onClick={cancelDelete}>Keep</button>
          </div>
        ) : (
          <button type="button" className="btn btn-ghost btn-danger-text" onClick={askDelete}><Trash2 size={15} aria-hidden="true" />Delete lead</button>
        )}
      </div>
    </div>
  );
}
