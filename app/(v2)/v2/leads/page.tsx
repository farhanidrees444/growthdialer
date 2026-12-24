'use client';

import { useSaved, useSavedValue } from '@/components/v2/saved';
import { saveCsv } from '@/components/v2/save-csv';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, Bookmark, Columns3, Download, FolderInput, Phone, PhoneCall, Trash2, Upload, UserRoundCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, LoadError, PageHeader, SearchField, ago } from '@/components/v2/ui';
import { LeadDrawer, LeadName, Result, listName, SET_STATUS, STATUS, StatusTag, canCall, sendLead } from '@/components/v2/lead';
import { Flag, PhoneNumber } from '@/components/v2/phone-number';
import { useNarrow } from '@/components/v2/queue-table';
import { phoneInfo } from '@/lib/v2/phone-info';
import { Menu, MenuCheck, MenuCheckMark, Pop, Select } from '@/components/v2/controls';
import { isTyping, keysBlocked, useNav } from '@/components/v2/nav-context';
import { useTeam } from '@/components/v2/use-team';
import { Pic } from '@/components/v2/pic';

interface Lead {
  id: string; name: string | null; company: string | null; title: string | null; phone: string | null;
  email?: string | null; notes?: string | null; addedAt?: string | null; list?: string | null;
  status: string; callbackAt: string | null; calls: number; lastCallAt: string | null; lastCallAnswered: boolean; lastResult: string | null;
}
interface LeadsData { leads: Lead[]; total: number; page: number; pageSize: number }

const FILTERS: Array<[string, string]> = [
  ['', 'All statuses'], ['new', 'New'], ['tried', 'Called, no result yet'], ['contacted', 'Contacted'], ['interested', 'Interested'], ['callback', 'Call back'],
  ['meeting_booked', 'Meeting booked'], ['not_interested', 'Not interested'], ['wrong_number', 'Wrong number'], ['invalid_phone', 'Number not valid'], ['dnc', 'Do not call'],
];
const SORTS: Array<[string, string]> = [
  ['newest', 'Newest first'], ['oldest', 'Oldest first'], ['name_az', 'Name A to Z'], ['name_za', 'Name Z to A'], ['company_az', 'Company A to Z'],
];
const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** Columns after the name. The user picks which to show; the choice stays on this device. */
const COLUMNS: Array<{ id: string; label: string; width: number; className: string; show: (l: Lead) => React.ReactNode }> = [
  { id: 'phone', label: 'Phone', width: 196, className: 'c-phone', show: (l) => <PhoneNumber value={l.phone} /> },
  { id: 'place', label: 'Location', width: 150, className: 'c-place', show: (l) => phoneInfo(l.phone).place },
  { id: 'email', label: 'Email', width: 220, className: 'c-more', show: (l) => l.email },
  { id: 'status', label: 'Status', width: 140, className: 'c-status', show: (l) => <StatusTag status={l.status} /> },
  { id: 'calls', label: 'Calls', width: 70, className: 'c-more num', show: (l) => l.calls || <span className="mute">0</span> },
  { id: 'last', label: 'Last result', width: 210, className: 'c-last', show: (l) => <Result value={l.lastResult} note={l.lastCallAt ? ago(l.lastCallAt).toLowerCase() : undefined} /> },
  { id: 'callback', label: 'Call back on', width: 130, className: 'c-more num', show: (l) => day(l.callbackAt) },
  { id: 'list', label: 'List', width: 160, className: 'c-more', show: (l) => (l.list ? listName(l.list) : '') },
  { id: 'added', label: 'Added', width: 130, className: 'c-more num', show: (l) => day(l.addedAt) },
];
const USUAL = ['phone', 'place', 'status', 'last'];
const isColumns = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => COLUMNS.some((c) => c.id === x));
/** A search, a status and a sort order, saved under a name. */
interface View { name: string; q: string; status: string; sort: string; list?: string }
const isViews = (v: unknown): v is View[] => Array.isArray(v) && v.every((x) => typeof x === 'object' && x !== null && typeof (x as View).name === 'string' && typeof (x as View).q === 'string');

export default function LeadsPage() {
  const [columns, setColumns] = useSavedValue<string[]>('gd_v2_leads_columns', USUAL, isColumns);
  const [views, setViews] = useSavedValue<View[]>('gd_v2_leads_views', [], isViews);
  const [list, setList] = useState('');
  const [lists, setLists] = useState<Array<{ name: string; count: number }>>([]);
  const [moving, setMoving] = useState(false);
  const [newList, setNewList] = useState('');
  const [naming, setNaming] = useState(false);
  const [viewName, setViewName] = useState('');
  const [exporting, setExporting] = useState(false);
  const narrow = useNarrow();
  const shownColumns = COLUMNS.filter((c) => columns.includes(c.id));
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

  // Only the newest question counts: a slow answer for the filters before must not come back over it.
  const asked = useRef(0);
  const load = useCallback(async () => {
    asked.current += 1;
    const mine = asked.current;
    try {
      const res = await fetch(`/api/v2/leads?page=${page}&q=${encodeURIComponent(q)}&status=${status}&list=${encodeURIComponent(list)}&sort=${sort}`, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      const json = (await res.json()) as LeadsData;
      if (mine !== asked.current) return;
      setData(json);
      setFailed(false);
    } catch {
      if (mine === asked.current) setFailed(true);
    }
  }, [page, q, status, list, sort]);

  useEffect(() => { queueMicrotask(() => void load()); }, [load]);
  const loadLists = useCallback(() => fetch('/api/v2/lists', { credentials: 'same-origin' }).then((res) => (res.ok ? res.json() : null)).then((d: { lists?: Array<{ name: string; count: number }> } | null) => { if (Array.isArray(d?.lists)) setLists(d.lists); }).catch(() => undefined), []);
  useEffect(() => { void loadLists(); }, [loadLists]);
  // Settings opens this page on the people who must not be called.
  useEffect(() => { const asked = new URLSearchParams(window.location.search).get('status') ?? ''; if (FILTERS.some(([v]) => v && v === asked)) queueMicrotask(() => setStatus(asked)); }, []);
  useEffect(() => { queueMicrotask(() => { setPicked(new Set()); setCursor(0); }); }, [page, q, status, list, sort]);

  const leads = useMemo(() => data?.leads ?? [], [data]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const allPicked = leads.length > 0 && leads.every((l) => picked.has(l.id));
  const filtered = Boolean(q || status || list);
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
  const moveTo = async (name: string) => {
    if (!name.trim()) return;
    setBusy(true);
    const result = await sendLead('POST', { action: 'list', list: name.trim(), ids: [...picked] });
    setBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    const n = result.affected ?? picked.size;
    setPicked(new Set()); setMoving(false); setNewList('');
    toast(`${n} ${n === 1 ? 'lead' : 'leads'} moved to ${name.trim()}`);
    void load(); void loadLists();
  };
  const setStatusFor = async (ids: string[], value: string) => {
    setBusy(true);
    const result = await sendLead('POST', { action: 'status', status: value, ids });
    setBusy(false);
    if (!result.ok) { toast.error(result.error); return; }
    setPicked(new Set());
    const n = result.affected ?? ids.length;
    toast(`${n} ${n === 1 ? 'lead' : 'leads'} set to ${STATUS[value]}`, result.kept ? { description: `${result.kept} asked not to be called and ${result.kept === 1 ? 'was' : 'were'} left as is.` } : undefined);
    void load();
  };

  const { me } = useNav();
  const { others } = useTeam(me !== null && me.role !== 'rep');
  const [giving, setGiving] = useState(false);
  const [giveTo, setGiveTo] = useState('');
  const [wholeList, setWholeList] = useState(false);
  const inList = lists.find((x) => x.name === list) ?? null;
  const give = async () => {
    const to = giveTo || (others.length === 1 ? others[0].userId! : '');
    if (!to) return;
    setBusy(true);
    const send = async (body: unknown) => {
      try {
        const res = await fetch('/api/v2/team/give', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const json = (await res.json().catch(() => ({}))) as { error?: string; affected?: number; kept?: number; ids?: string[]; name?: string };
        return res.ok ? { ...json, ok: true } : { ok: false, error: json.error ?? 'We could not hand over these leads. Try again.' } as typeof json & { ok: boolean };
      } catch { return { ok: false, error: 'No connection. Check your internet and try again.' } as { ok: boolean; error?: string; affected?: number; kept?: number; ids?: string[]; name?: string }; }
    };
    const done = await send(wholeList && inList ? { to, list: inList.name } : { to, ids: [...picked] });
    setBusy(false);
    if (!done.ok) { toast.error(done.error); return; }
    setPicked(new Set()); setGiving(false); setWholeList(false);
    const n = done.affected ?? 0, kept = done.kept ?? 0;
    toast(`${n.toLocaleString()} ${n === 1 ? 'lead' : 'leads'} handed to ${done.name}`, {
      ...(kept ? { description: `${kept} stayed with you, because ${done.name} already has them.` } : {}),
      ...(n ? { action: { label: 'Undo', onClick: () => { void send({ to, ids: done.ids, back: true }).then((back) => { if (back.ok) toast('They are back with you'); else toast.error(back.error); void load(); void loadLists(); }); } } } : {}),
    });
    void load(); void loadLists();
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

  const inView = views.findIndex((v) => v.q === q && v.status === status && (v.list ?? '') === list && v.sort === sort);
  const openView = (v: View | null) => { setInput(v?.q ?? ''); setQ(v?.q ?? ''); setStatus(v?.status ?? ''); setList(v?.list ?? ''); if (v) setSort(v.sort); setPage(0); };
  const saveView = () => {
    const name = viewName.trim().slice(0, 30);
    if (!name) return;
    setViews([...views.filter((v) => v.name !== name), { name, q, status, sort, list }].slice(-8));
    setNaming(false); setViewName('');
  };
  const exportLeads = async () => {
    setExporting(true);
    try {
      const all: Lead[] = [];
      for (let n = 0; n < 40; n += 1) {
        const res = await fetch(`/api/v2/leads?all=1&page=${n}&q=${encodeURIComponent(q)}&status=${status}&list=${encodeURIComponent(list)}&sort=${sort}`, { credentials: 'same-origin' });
        if (!res.ok) throw new Error(String(res.status));
        const part = (await res.json()) as LeadsData;
        all.push(...part.leads);
        if (all.length >= part.total || part.leads.length === 0) break;
      }
      saveCsv('GrowthDialer leads', ['Name', 'Company', 'Job title', 'Phone', 'Email', 'Location', 'Status', 'Calls', 'Last call', 'Last result', 'Call back on', 'List', 'Added', 'Notes'],
        all.map((l) => [l.name, l.company, l.title, l.phone, l.email, phoneInfo(l.phone).place, STATUS[l.status] ?? l.status, l.calls, l.lastCallAt, l.lastResult?.replace(/_/g, ' '), l.callbackAt, l.list ? listName(l.list) : '', l.addedAt, l.notes]));
    } catch { toast.error('We could not export your leads. Try again.'); } finally { setExporting(false); }
  };
  const clear = () => { setInput(''); setQ(''); setStatus(''); setList(''); setPage(0); };
  const empty = data && leads.length === 0;

  return (
    <div className="fit">
      <PageHeader title="Leads" sub={data ? `${data.total.toLocaleString()} ${data.total === 1 ? 'lead' : 'leads'}${filtered ? ' match' : ''}` : ''}>
        {data && data.total > 0 && <button type="button" className="btn btn-lg" disabled={exporting} onClick={() => void exportLeads()}><Download size={16} aria-hidden="true" />{exporting ? 'Exporting…' : 'Export'}</button>}
        <Link href="/v2/leads/import" className="btn btn-lg btn-primary no-underline"><Upload size={16} aria-hidden="true" />Import leads</Link>
      </PageHeader>
      {views.length > 0 && (
        <nav className="view-tabs bleed" aria-label="Saved views">
          <button type="button" aria-current={!filtered && inView < 0 ? 'page' : undefined} onClick={() => openView(null)}>All leads</button>
          {views.map((v, i) => (
            <span key={v.name}>
              <button type="button" aria-current={i === inView ? 'page' : undefined} onClick={() => openView(v)}>{v.name}</button>
              {i === inView && <button type="button" className="view-x" aria-label={`Remove the view ${v.name}`} title="Remove this view" onClick={() => { setViews(views.filter((x) => x.name !== v.name)); toast(`View removed: ${v.name}`, { action: { label: 'Undo', onClick: () => setViews(views) } }); }}><X size={13} aria-hidden="true" /></button>}
            </span>
          ))}
        </nav>
      )}
      <div className="q-tools bleed">
        <div className="w-[260px] max-md:w-auto max-md:flex-1"><SearchField id="lead-search" label="Find a lead" value={input} onChange={setInput} placeholder="Find a lead" /></div>
        <Select label="Filter by status" value={status} onChange={(v) => { setStatus(v); setPage(0); }} className={status ? '' : 'btn-dashed'} options={FILTERS.map(([value, label]) => ({ value, label }))} />
        {(lists.length > 1 || list) && <Select label="Filter by list" value={list} onChange={(v) => { setList(v); setPage(0); }} className={list ? '' : 'btn-dashed'} options={[{ value: '', label: 'Every list' }, ...lists.map((x) => ({ value: x.name, label: listName(x.name), hint: x.count.toLocaleString() }))]} />}
        {filtered && <button type="button" className="btn btn-ghost" onClick={clear}>Clear</button>}
        {filtered && inView < 0 && (
          <Pop label="Save this view" triggerClass="btn btn-ghost keep-wide" align="start" width={300} focusId="view-name" open={naming} onOpenChange={setNaming} trigger={<><Bookmark size={15} aria-hidden="true" />Save view</>}>
            <form className="view-name" onSubmit={(e) => { e.preventDefault(); saveView(); }}>
              <input id="view-name" className="field" aria-label="Name of the view" placeholder="Name, for example Hot leads" maxLength={30} value={viewName} onChange={(e) => setViewName(e.target.value)} />
              <button type="submit" className="btn btn-primary" disabled={!viewName.trim()}>Save</button>
            </form>
          </Pop>
        )}
        <span className="flex-1" />
        <Select label="Sort leads" value={sort} onChange={(v) => { setSort(v); setPage(0); }} icon={<ArrowUpDown size={15} aria-hidden="true" />} className="no-chev keep-wide" options={SORTS.map(([value, label]) => ({ value, label }))} />
        <span className="keep-wide">
          <Menu label="Choose columns" triggerClass="btn btn-icon36" trigger={<Columns3 size={15} aria-hidden="true" />} width={200}>
            {COLUMNS.map((c) => (
              <MenuCheck key={c.id} className="mi" checked={columns.includes(c.id)} onCheckedChange={() => setColumns(columns.includes(c.id) ? columns.filter((x) => x !== c.id) : [...columns, c.id])} closeOnClick={false}>
                {c.label}<MenuCheckMark className="tick" keepMounted={false}>✓</MenuCheckMark>
              </MenuCheck>
            ))}
          </Menu>
        </span>
      </div>

      {failed && !data ? <div className="q-scroll bleed bleed-pad"><div className="py-4"><LoadError retry={() => void load()} /></div></div> : empty ? (
        <div className="q-scroll bleed empty">
          <Pic name={filtered ? 'search' : 'leads'} />
          <h2>{filtered ? 'Nobody matches' : 'No leads yet'}</h2>
          <p>{filtered ? 'Try another name, number or status.' : 'Upload a spreadsheet of people to call. A name and a phone number is enough.'}</p>
          {filtered ? <button type="button" className="btn btn-lg" onClick={clear}>Clear filters</button> : <Link href="/v2/leads/import" className="btn btn-lg btn-primary no-underline"><Upload size={16} aria-hidden="true" />Import leads</Link>}
        </div>
      ) : (
        <div className="q-scroll bleed">
          <table className="q" style={{ minWidth: 300 + shownColumns.reduce((w, c) => w + (narrow && c.id === 'place' ? 0 : c.width), 0) }}>
            <thead>
              <tr>
                <th scope="col" className="c-pick" style={{ width: 48 }}><input type="checkbox" aria-label="Select every lead on this page" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(leads.map((l) => l.id)))} /></th>
                <th scope="col" className="c-who">Lead</th>
                {shownColumns.map((c) => <th key={c.id} scope="col" className={c.className} style={{ width: c.width }}>{c.label}</th>)}
                <th scope="col" style={{ width: 68 }}><span className="sr-only">Call</span></th>
              </tr>
            </thead>
            <tbody>
              {!data ? Array.from({ length: 13 }, (_, i) => (
                <tr key={i} aria-hidden="true">
                  <td className="c-pick"><span className="skel" style={{ width: 17, height: 17 }} /></td>
                  <th className="c-who"><div className="who"><span className="skel" style={{ width: 30, height: 30, borderRadius: '50%' }} /><span className="skel" style={{ width: 90 + ((i * 37) % 60), height: 12 }} /></div></th>
                  {shownColumns.map((c) => <td key={c.id} className={c.className}><span className="skel" style={{ width: '65%', height: 12 }} /></td>)}
                  <td />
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
                    {shownColumns.map((c) => <td key={c.id} className={c.className}>{c.show(l)}</td>)}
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
          <span className="push" />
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
              <button type="button" className="btn btn-primary" onClick={() => { try { sessionStorage.setItem('gd_v2_call_ids', [...picked].join(',')); } catch { /* the Dialer opens with everyone */ } router.push('/v2/dialer'); }}><PhoneCall size={15} aria-hidden="true" />Call them</button>
              <Pop label="Move to a list" side="top" align="center" width={300} focusId="move-list" open={moving} onOpenChange={setMoving} disabled={busy} trigger={<><FolderInput size={15} aria-hidden="true" />Move to list</>}>
                <form className="view-name" onSubmit={(e) => { e.preventDefault(); void moveTo(newList); }}>
                  <input id="move-list" className="field" aria-label="Name of the list" placeholder="Name of the list" list="known-lists" maxLength={60} value={newList} onChange={(e) => setNewList(e.target.value)} />
                  <datalist id="known-lists">{lists.map((x) => <option key={x.name} value={x.name} />)}</datalist>
                  <button type="submit" className="btn btn-primary" disabled={!newList.trim() || busy}>Move</button>
                </form>
              </Pop>
              {others.length > 0 && (
                <Pop label="Hand to a colleague" side="top" align="center" width={300} open={giving} onOpenChange={setGiving} disabled={busy} trigger={<><UserRoundCheck size={15} aria-hidden="true" />Hand to</>}>
                  <form className="invite" onSubmit={(e) => { e.preventDefault(); void give(); }}>
                    <div className="formrow">Who calls them<Select label="Who calls them" placeholder="Choose a colleague" value={giveTo || (others.length === 1 ? others[0].userId! : '')} onChange={setGiveTo} className="btn-wide" options={others.map((p) => ({ value: p.userId!, label: p.name }))} /></div>
                    {inList && <label className="flex items-start gap-2.5"><input type="checkbox" className="mt-1" checked={wholeList} onChange={(e) => setWholeList(e.target.checked)} /><span>The whole list {listName(inList.name)}, {inList.count.toLocaleString()} {inList.count === 1 ? 'lead' : 'leads'}</span></label>}
                    <p className="mute text-[13px]">They move from your leads to theirs. You see their calls in Team.</p>
                    <button type="submit" className="btn btn-primary" disabled={busy || (!giveTo && others.length !== 1)}>{busy ? 'One moment…' : wholeList && inList ? `Hand over ${inList.count.toLocaleString()}` : `Hand over ${picked.size}`}</button>
                  </form>
                </Pop>
              )}
              <Select label="Set status" placeholder="Set status" value="" disabled={busy} onChange={(v) => { if (v) void setStatusFor([...picked], v); }} options={SET_STATUS.map(([value, label]) => ({ value, label }))} />
              <button type="button" className="btn btn-danger-text" disabled={busy} onClick={() => setConfirm([...picked])}><Trash2 size={15} aria-hidden="true" />Delete</button>
              <button type="button" className="btn btn-icon36 btn-ghost" aria-label="Clear selection" title="Clear selection" onClick={() => setPicked(new Set())}><X size={16} aria-hidden="true" /></button>
            </>
          )}
        </div>
      )}
      <LeadDrawer lead={open} onClose={() => setOpenId(null)} onSaved={() => { void load(); void loadLists(); }} onDelete={async (id) => { await removeLeads([id]); }} />
    </div>
  );
}
