'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Phone, Trash2, X } from 'lucide-react';
import { Avatar, Badge, Card, EmptyState, LoadError, PageHeader, SearchField, SkeletonRows, ago, type Tone } from '@/components/v2/ui';

interface Lead {
  id: string; name: string | null; company: string | null; title: string | null; phone: string | null;
  status: string; callbackAt: string | null; calls: number; lastCallAt: string | null; lastCallAnswered: boolean;
}
interface LeadsData { leads: Lead[]; total: number; page: number; pageSize: number }

const STATUS: Record<string, string> = {
  new: 'New', queued: 'New', contacted: 'Contacted', connected: 'Contacted', interested: 'Interested', callback: 'Callback',
  meeting_booked: 'Meeting booked', not_interested: 'Not interested', dnc: 'Do not call', do_not_call: 'Do not call', done: 'Done',
};
const FILTERS: Array<[string, string]> = [
  ['', 'All statuses'], ['new', 'New'], ['contacted', 'Contacted'], ['interested', 'Interested'], ['callback', 'Callback'],
  ['meeting_booked', 'Meeting booked'], ['not_interested', 'Not interested'], ['dnc', 'Do not call'],
];
const SET_STATUS: Array<[string, string]> = [
  ['new', 'New'], ['contacted', 'Contacted'], ['interested', 'Interested'], ['callback', 'Callback'],
  ['meeting_booked', 'Meeting booked'], ['not_interested', 'Not interested'], ['do_not_call', 'Do not call'],
];
const SORTS: Array<[string, string]> = [
  ['newest', 'Newest first'], ['oldest', 'Oldest first'], ['name_az', 'Name A to Z'], ['name_za', 'Name Z to A'], ['company_az', 'Company A to Z'],
];
const STATUS_TONE: Record<string, Tone> = {
  contacted: 'accent', connected: 'accent', interested: 'ok', meeting_booked: 'ok', callback: 'wait',
  not_interested: 'bad', dnc: 'bad', do_not_call: 'bad',
};
const FIELD = 'field';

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
  const [data, setData] = useState<LeadsData | null>(null);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(0);
  const [input, setInput] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('newest');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<Lead | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean; undo?: string[] } | null>(null);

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
  useEffect(() => { queueMicrotask(() => setPicked(new Set())); }, [page, q, status, sort]);

  const leads = data?.leads ?? [];
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const allPicked = leads.length > 0 && leads.every((l) => picked.has(l.id));
  const filtered = Boolean(q || status);

  const toggle = (id: string) => setPicked((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const toggleAll = () => setPicked(allPicked ? new Set() : new Set(leads.map((l) => l.id)));
  const sortBy = (az: string, za: string) => { setSort((s) => (s === az ? za : az)); setPage(0); };
  const arrow = (az: string, za: string) => (sort === az ? <ArrowUp size={13} aria-hidden /> : sort === za ? <ArrowDown size={13} aria-hidden /> : null);

  const removeLeads = async (ids: string[]) => {
    setBusy(true);
    const result = await send('POST', { action: 'delete', ids });
    setBusy(false);
    setConfirmDelete(null);
    if (!result.ok) { setNotice({ text: result.error ?? '', bad: true }); return; }
    setPicked(new Set());
    setNotice({ text: `${result.affected ?? ids.length} ${(result.affected ?? ids.length) === 1 ? 'lead' : 'leads'} deleted.`, undo: ids });
    void load();
  };
  const undoDelete = async (ids: string[]) => {
    const result = await send('POST', { action: 'restore', ids });
    setNotice(result.ok ? { text: 'Leads restored.' } : { text: result.error ?? '', bad: true });
    void load();
  };
  const setStatusFor = async (ids: string[], value: string) => {
    setBusy(true);
    const result = await send('POST', { action: 'status', status: value, ids });
    setBusy(false);
    if (!result.ok) { setNotice({ text: result.error ?? '', bad: true }); return; }
    setPicked(new Set());
    setNotice({ text: `Status changed to ${STATUS[value]} for ${result.affected ?? ids.length} ${(result.affected ?? ids.length) === 1 ? 'lead' : 'leads'}.` });
    void load();
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Leads" sub={data ? `${data.total.toLocaleString()} ${data.total === 1 ? 'lead' : 'leads'}${filtered ? ' match your filters' : ''}.` : 'Your leads and their call history.'}>
        <Link href="/v2/leads/import" className="btn no-underline">Import leads</Link>
        <Link href="/v2/dialer" className="btn btn-primary no-underline">Start dialing</Link>
      </PageHeader>

      <div className="toolbar">
        <SearchField id="lead-search" label="Search leads" value={input} onChange={setInput} placeholder="Search name, company or number" />
        <label className="sr-only" htmlFor="lead-status">Filter by status</label>
        <select id="lead-status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0); }} className={FIELD}>
          {FILTERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <label className="sr-only" htmlFor="lead-sort">Sort leads</label>
        <select id="lead-sort" value={sort} onChange={(e) => { setSort(e.target.value); setPage(0); }} className={FIELD}>
          {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        {filtered && <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setInput(''); setStatus(''); setPage(0); }}>Clear filters</button>}
      </div>

      {notice && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--line)] bg-white px-4 py-3 text-sm" style={{ color: notice.bad ? 'var(--bad)' : 'var(--ink)' }}>
          <span className="flex-1">{notice.text}</span>
          {notice.undo && <button type="button" className="btn" onClick={() => void undoDelete(notice.undo!)}>Undo</button>}
          <button type="button" className="btn" aria-label="Dismiss" onClick={() => setNotice(null)}><X size={16} aria-hidden /></button>
        </div>
      )}

      {picked.size > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--accent)] bg-white px-4 py-3 text-sm">
          <span className="font-semibold">{picked.size} selected</span>
          <label className="sr-only" htmlFor="bulk-status">Change status of selected leads</label>
          <select id="bulk-status" value="" disabled={busy} onChange={(e) => { if (e.target.value) void setStatusFor([...picked], e.target.value); }} className={FIELD}>
            <option value="">Change status…</option>
            {SET_STATUS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <button type="button" className="btn" disabled={busy} style={{ color: 'var(--bad)' }} onClick={() => setConfirmDelete([...picked])}><Trash2 size={16} aria-hidden className="mr-2" />Delete</button>
          <button type="button" className="btn" onClick={() => setPicked(new Set())}>Clear selection</button>
        </div>
      )}

      {confirmDelete && (
        <div role="alertdialog" aria-label="Confirm delete" className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--bad)] bg-white px-4 py-3 text-sm">
          <span className="flex-1">Delete {confirmDelete.length} {confirmDelete.length === 1 ? 'lead' : 'leads'}? Their call history stays in Activity. You can undo right after.</span>
          <button type="button" className="btn" disabled={busy} style={{ background: 'var(--bad)', borderColor: 'var(--bad)', color: '#fff' }} onClick={() => void removeLeads(confirmDelete)}>{busy ? 'Deleting…' : 'Yes, delete'}</button>
          <button type="button" className="btn" disabled={busy} onClick={() => setConfirmDelete(null)}>Cancel</button>
        </div>
      )}

      {failed && !data && <LoadError retry={() => void load()} />}

      <Card className="overflow-x-auto">
        {data && leads.length === 0 ? (
          <EmptyState title={filtered ? 'No lead matches your filters' : 'No leads yet'} text={filtered ? 'Try a different search or status.' : 'Import a list to start calling. Each lead keeps its own call history.'} />
        ) : (
          <table>
            <thead>
              <tr>
                <th className="w-10"><input type="checkbox" aria-label="Select all leads on this page" checked={allPicked} onChange={toggleAll} className="h-4 w-4" /></th>
                <th><button type="button" className="inline-flex items-center gap-1 font-[inherit] uppercase tracking-[inherit]" onClick={() => sortBy('name_az', 'name_za')}>Lead {arrow('name_az', 'name_za')}</button></th>
                <th className="hidden xl:table-cell"><button type="button" className="inline-flex items-center gap-1 font-[inherit] uppercase tracking-[inherit]" onClick={() => sortBy('company_az', 'newest')}>Company {arrow('company_az', '')}</button></th>
                <th>Phone</th><th>Status</th><th>Calls</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id} className={`row ${picked.has(l.id) ? 'row-on' : ''}`}>
                  <td><input type="checkbox" aria-label={`Select ${l.name ?? l.phone ?? 'lead'}`} checked={picked.has(l.id)} onChange={() => toggle(l.id)} className="h-4 w-4" /></td>
                  <td>
                    <div className="flex items-center gap-3">
                      <Avatar name={l.name} />
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{l.name ?? l.phone ?? 'No name'}</div>
                        {l.title && <div className="truncate text-[13px] text-[var(--mute)]">{l.title}</div>}
                        {l.company && <div className="truncate text-[13px] text-[var(--mute)] xl:hidden">{l.company}</div>}
                        {!l.name && <button type="button" className="text-[13px] font-medium text-[var(--accent)] hover:underline" onClick={() => setEditing(l)}>Add a name</button>}
                      </div>
                    </div>
                  </td>
                  <td className="hidden xl:table-cell">{l.company ?? '—'}</td>
                  <td className="num whitespace-nowrap">{l.phone ?? '—'}</td>
                  <td><Badge tone={STATUS_TONE[l.status] ?? 'mute'}>{STATUS[l.status] ?? 'New'}</Badge></td>
                  <td className="text-[13px]">
                    {l.lastCallAt ? (
                      <>
                        <div className="whitespace-nowrap font-semibold"><span className="num">{l.calls}</span> {l.calls === 1 ? 'call' : 'calls'}</div>
                        <div className="whitespace-nowrap" style={{ color: l.lastCallAnswered ? 'var(--ok)' : 'var(--mute)' }}>{l.lastCallAnswered ? 'Connected' : 'No answer'} · {ago(l.lastCallAt)}</div>
                      </>
                    ) : <span className="whitespace-nowrap text-[var(--mute)]">Not called yet</span>}
                  </td>
                  <td>
                    <div className="row-actions">
                      {l.phone && l.status !== 'dnc' && l.status !== 'do_not_call' && (
                        <Link href={`/v2/dialer?lead=${l.id}`} className="btn btn-icon no-underline" aria-label={`Call ${l.name ?? l.phone}`} title="Call"><Phone size={16} aria-hidden /></Link>
                      )}
                      <button type="button" className="btn btn-icon btn-ghost quiet" aria-label={`Edit ${l.name ?? l.phone ?? 'lead'}`} title="Edit" onClick={() => setEditing(l)}><Pencil size={16} aria-hidden /></button>
                      <button type="button" className="btn btn-icon btn-ghost btn-danger-text quiet" aria-label={`Delete ${l.name ?? l.phone ?? 'lead'}`} title="Delete" onClick={() => setConfirmDelete([l.id])}><Trash2 size={16} aria-hidden /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!data && !failed && <SkeletonRows cols={5} />}
      </Card>

      {data && pages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-end gap-3 text-sm">
          <button type="button" className="btn" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Previous</button>
          <span className="num text-[var(--mute)]">Page {page + 1} of {pages}</span>
          <button type="button" className="btn" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>Next</button>
        </nav>
      )}

      {editing && <EditLead lead={editing} close={() => setEditing(null)} saved={() => { setEditing(null); setNotice({ text: 'Lead saved.' }); void load(); }} />}
    </div>
  );
}

function EditLead({ lead, close, saved }: { lead: Lead; close: () => void; saved: () => void }) {
  const [name, setName] = useState(lead.name ?? '');
  const [company, setCompany] = useState(lead.company ?? '');
  const [title, setTitle] = useState(lead.title ?? '');
  const [phone, setPhone] = useState(lead.phone ?? '');
  const [status, setStatus] = useState(lead.status === 'queued' ? 'new' : lead.status === 'connected' ? 'contacted' : lead.status === 'dnc' ? 'do_not_call' : lead.status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    const body: Record<string, unknown> = { id: lead.id, name, company, title };
    if (phone.trim() !== (lead.phone ?? '')) body.phone = phone;
    if (SET_STATUS.some(([value]) => value === status)) body.status = status;
    const result = await send('PATCH', body);
    setBusy(false);
    if (result.ok) saved(); else setError(result.error ?? '');
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4" style={{ background: 'rgba(15,23,42,.45)' }} onClick={close}>
      <form aria-label="Edit lead" onSubmit={save} onClick={(e) => e.stopPropagation()} className="card flex w-full max-w-md flex-col gap-4 p-6" style={{ background: '#fff' }}>
        <div className="flex items-center justify-between">
          <h2 className="m-0 text-lg font-bold">Edit lead</h2>
          <button type="button" className="btn" style={{ padding: '0 12px' }} aria-label="Close" onClick={close}><X size={16} aria-hidden /></button>
        </div>
        <label className="flex flex-col gap-1 text-sm font-semibold">Name<input autoFocus value={name} onChange={(e) => setName(e.target.value)} className={`${FIELD} font-normal`} /></label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Company<input value={company} onChange={(e) => setCompany(e.target.value)} className={`${FIELD} font-normal`} /></label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Job title<input value={title} onChange={(e) => setTitle(e.target.value)} className={`${FIELD} font-normal`} /></label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Phone, with country code<input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" className={`${FIELD} num font-normal`} /></label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Status
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${FIELD} font-normal`}>
            {!SET_STATUS.some(([value]) => value === status) && <option value={status}>{STATUS[status] ?? 'New'}</option>}
            {SET_STATUS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {error && <div role="alert" className="text-sm" style={{ color: 'var(--bad)' }}>{error}</div>}
        <div className="flex justify-end gap-3">
          <button type="button" className="btn" onClick={close}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </div>
  );
}
