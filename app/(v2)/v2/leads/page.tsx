'use client';

import { useSaved } from '@/components/v2/saved';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, Phone, Trash2, Upload, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, LoadError, PageHeader, SearchField, ago } from '@/components/v2/ui';
import { LeadDrawer, LeadName, Result, SET_STATUS, STATUS, StatusTag, canCall, sendLead } from '@/components/v2/lead';
import { Flag, PhoneNumber } from '@/components/v2/phone-number';
import { phoneInfo } from '@/lib/v2/phone-info';
import { Select } from '@/components/v2/controls';
import { isTyping, keysBlocked } from '@/components/v2/nav-context';

interface Lead {
  id: string; name: string | null; company: string | null; title: string | null; phone: string | null;
  status: string; callbackAt: string | null; calls: number; lastCallAt: string | null; lastCallAnswered: boolean; lastResult: string | null;
}
interface LeadsData { leads: Lead[]; total: number; page: number; pageSize: number }

const FILTERS: Array<[string, string]> = [
  ['', 'All statuses'], ['new', 'New'], ['contacted', 'Contacted'], ['interested', 'Interested'], ['callback', 'Call back'],
  ['meeting_booked', 'Meeting booked'], ['not_interested', 'Not interested'], ['dnc', 'Do not call'],
];
const SORTS: Array<[string, string]> = [
  ['newest', 'Newest first'], ['oldest', 'Oldest first'], ['name_az', 'Name A to Z'], ['name_za', 'Name Z to A'], ['company_az', 'Company A to Z'],
];
export default function LeadsPage() {
  const router = useRouter();
  const [data, setData] = useState<LeadsData | null>(null);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(0);
  const [input, setInput] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useSaved<string>('gd_v2_leads_sort', 'newest', SORTS.map(([value]) => value));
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
  const removeLeads = async (ids: string[]) => {
    setBusy(true);
    const result = await sendLead('POST', { action: 'delete', ids });
    setBusy(false);
    setConfirm(null);
    if (!result.ok) { toast.error(result.error); return; }
    setPicked(new Set());
    setOpenId(null);
    const n = result.affected ?? ids.length;
    toast(`${n} ${n === 1 ? 'lead' : 'leads'} deleted`, {
      action: { label: 'Undo', onClick: () => { void sendLead('POST', { action: 'restore', ids }).then((r) => { if (r.ok) toast('Restored'); else toast.error(r.error); void load(); }); } },
    });
    void load();
  };
  const setStatusFor = async (ids: string[], value: string) => {
    setBusy(true);
    const result = await sendLead('POST', { action: 'status', status: value, ids });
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

  const clear = () => { setInput(''); setStatus(''); setPage(0); };
  const empty = data && leads.length === 0;

  return (
    <div className="fit">
      <PageHeader title="People" sub={data ? `${data.total.toLocaleString()} ${data.total === 1 ? 'lead' : 'leads'}${filtered ? ' match' : ''}` : ''}>
        <Link href="/v2/leads/import" className="btn btn-lg btn-primary no-underline"><Upload size={16} aria-hidden="true" />Import leads</Link>
      </PageHeader>
      <div className="q-tools bleed">
        <div className="w-[260px] max-md:w-auto max-md:flex-1"><SearchField id="lead-search" label="Find a lead" value={input} onChange={setInput} placeholder="Find a lead" /></div>
        <Select label="Filter by status" value={status} onChange={(v) => { setStatus(v); setPage(0); }} className={status ? '' : 'btn-dashed'} options={FILTERS.map(([value, label]) => ({ value, label }))} />
        {filtered && <button type="button" className="btn btn-ghost" onClick={clear}>Clear</button>}
        <span className="flex-1" />
        <Select label="Sort leads" value={sort} onChange={(v) => { setSort(v); setPage(0); }} icon={<ArrowUpDown size={15} aria-hidden="true" />} className="no-chev keep-wide" options={SORTS.map(([value, label]) => ({ value, label }))} />
      </div>

      {failed && !data ? <div className="q-scroll bleed bleed-pad"><div className="py-4"><LoadError retry={() => void load()} /></div></div> : empty ? (
        <div className="q-scroll bleed empty">
          <span className="empty-pic"><Users size={28} aria-hidden="true" /></span>
          <h2>{filtered ? 'Nobody matches' : 'No leads yet'}</h2>
          <p>{filtered ? 'Try another name, number or status.' : 'Upload a spreadsheet of people to call. A name and a phone number is enough.'}</p>
          {filtered ? <button type="button" className="btn btn-lg" onClick={clear}>Clear filters</button> : <Link href="/v2/leads/import" className="btn btn-lg btn-primary no-underline"><Upload size={16} aria-hidden="true" />Import leads</Link>}
        </div>
      ) : (
        <div className="q-scroll bleed">
          <table className="q">
            <thead>
              <tr>
                <th scope="col" className="c-pick" style={{ width: 48 }}><input type="checkbox" aria-label="Select every lead on this page" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(leads.map((l) => l.id)))} /></th>
                <th scope="col" className="c-who">Lead</th>
                <th scope="col" className="c-phone" style={{ width: 196 }}>Phone</th>
                <th scope="col" className="c-place" style={{ width: 150 }}>Location</th>
                <th scope="col" className="c-status" style={{ width: 140 }}>Status</th>
                <th scope="col" className="c-last" style={{ width: 210 }}>Last result</th>
                <th scope="col" style={{ width: 68 }}><span className="sr-only">Call</span></th>
              </tr>
            </thead>
            <tbody>
              {!data ? Array.from({ length: 13 }, (_, i) => (
                <tr key={i} aria-hidden="true">
                  <td className="c-pick"><span className="skel" style={{ width: 17, height: 17 }} /></td>
                  <th className="c-who"><div className="who"><span className="skel" style={{ width: 30, height: 30, borderRadius: '50%' }} /><span className="skel" style={{ width: 90 + ((i * 37) % 60), height: 12 }} /></div></th>
                  <td className="c-phone"><span className="skel" style={{ width: 128, height: 12 }} /></td><td className="c-place"><span className="skel" style={{ width: '60%', height: 12 }} /></td>
                  <td className="c-status"><span className="skel" style={{ width: 70, height: 20 }} /></td><td className="c-last"><span className="skel" style={{ width: '65%', height: 12 }} /></td><td />
                </tr>
              )) : leads.map((l, i) => {
                const info = phoneInfo(l.phone);
                return (
                  <tr key={l.id} data-lead data-on={picked.has(l.id) || openId === l.id} data-cursor={i === cursor} onClick={() => { setCursor(i); setOpenId(l.id); }}>
                    <td className="c-pick"><input type="checkbox" aria-label={`Select ${l.name ?? info.text}`} checked={picked.has(l.id)} onClick={(e) => e.stopPropagation()} onChange={() => toggle(l.id)} /></td>
                    <th scope="row" className="c-who">
                      <div className="who">
                        <Avatar name={l.name} />
                        <div className="min-w-0">
                          <LeadName name={l.name} place={info.place} />
                          {(l.company || l.title) && <small>{[l.title, l.company].filter(Boolean).join(', ')}</small>}
                          <small className="c-mobile"><Flag code={info.country} width={16} />{l.name ? l.company ?? info.place : info.text}</small>
                        </div>
                      </div>
                    </th>
                    <td className="c-phone"><PhoneNumber value={l.phone} /></td>
                    <td className="c-place">{info.place}</td>
                    <td className="c-status"><StatusTag status={l.status} /></td>
                    <td className="c-last"><Result value={l.lastResult} note={l.lastCallAt ? ago(l.lastCallAt).toLowerCase() : undefined} /></td>
                    <td>{canCall(l) && <Link href={`/v2/dialer?lead=${l.id}`} className="call-dot" aria-label={`Call ${l.name ?? info.text}`} title="Call" onClick={(e) => e.stopPropagation()}><Phone size={15} aria-hidden="true" /></Link>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {data && !empty && (
        <footer className="q-foot q-foot-tall bleed">
          <span className="num">{(page * data.pageSize + 1).toLocaleString()} to {(page * data.pageSize + leads.length).toLocaleString()} of {data.total.toLocaleString()}</span>
          <span className="push keep-wide"><kbd>X</kbd>select</span>
          {pages > 1 && <span><button type="button" className="btn btn-sm" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Back</button><button type="button" className="btn btn-sm" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>Next</button></span>}
        </footer>
      )}

      {(picked.size > 0 || confirm) && (
        <div className="bulk" role="toolbar" aria-label="Selected leads">
          {confirm ? (
            <>
              <b>Delete {confirm.length} {confirm.length === 1 ? 'lead' : 'leads'}? Their calls stay in Calls.</b>
              <button type="button" className="btn btn-end" disabled={busy} onClick={() => void removeLeads(confirm)}>{busy ? 'Deleting…' : 'Delete'}</button>
              <button type="button" className="btn" disabled={busy} onClick={() => setConfirm(null)}>Keep</button>
            </>
          ) : (
            <>
              <b>{picked.size} selected</b>
              <Select label="Set status" placeholder="Set status" value="" disabled={busy} onChange={(v) => { if (v) void setStatusFor([...picked], v); }} options={SET_STATUS.map(([value, label]) => ({ value, label }))} />
              <button type="button" className="btn btn-danger-text" disabled={busy} onClick={() => setConfirm([...picked])}><Trash2 size={15} aria-hidden="true" />Delete</button>
              <button type="button" className="btn btn-icon36 btn-ghost" aria-label="Clear selection" title="Clear selection" onClick={() => setPicked(new Set())}><X size={16} aria-hidden="true" /></button>
            </>
          )}
        </div>
      )}
      <LeadDrawer lead={open} onClose={() => setOpenId(null)} onSaved={() => { toast('Saved'); void load(); }} onDelete={async (id) => { await removeLeads([id]); }} />
    </div>
  );
}
