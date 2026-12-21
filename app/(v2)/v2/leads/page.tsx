'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Card, EmptyState, LoadError, PageHeader, ago } from '@/components/v2/ui';

interface Lead {
  id: string; name: string | null; company: string | null; title: string | null; phone: string | null;
  status: string; callbackAt: string | null; calls: number; lastCallAt: string | null; lastCallAnswered: boolean;
}
interface LeadsData { leads: Lead[]; total: number; page: number; pageSize: number }

const STATUS: Record<string, string> = {
  new: 'New', queued: 'New', contacted: 'Contacted', interested: 'Interested', callback: 'Callback',
  meeting_booked: 'Meeting booked', not_interested: 'Not interested', dnc: 'Do not call', done: 'Done',
};

export default function LeadsPage() {
  const [data, setData] = useState<LeadsData | null>(null);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(0);
  const [input, setInput] = useState('');
  const [q, setQ] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => { setQ(input.trim()); setPage(0); }, 300);
    return () => window.clearTimeout(timer);
  }, [input]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/v2/leads?page=${page}&q=${encodeURIComponent(q)}`, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      setData((await res.json()) as LeadsData);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [page, q]);

  useEffect(() => { queueMicrotask(() => void load()); }, [load]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Leads" sub={data ? `${data.total.toLocaleString()} leads${q ? ` matching “${q}”` : ''}.` : 'Your leads and their call history.'}>
        <label className="sr-only" htmlFor="lead-search">Search leads</label>
        <input
          id="lead-search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Search name, company or number"
          className="min-h-11 w-full max-w-xs rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
        />
        <Link href="/v2/leads/import" className="btn no-underline">Import leads</Link>
        <Link href="/v2/dialer" className="btn btn-primary no-underline">Start dialing</Link>
      </PageHeader>

      {failed && !data && <LoadError retry={() => void load()} />}

      <Card className="overflow-x-auto">
        {data && data.leads.length === 0 ? (
          <EmptyState title={q ? 'No lead matches your search' : 'No leads yet'} text={q ? 'Try a different name, company or number.' : 'Import a list to start calling. Each lead keeps its own call history.'} />
        ) : (
          <table>
            <thead><tr><th>Lead</th><th>Company</th><th>Phone</th><th>Status</th><th>Calls</th><th>Last call</th><th><span className="sr-only">Call</span></th></tr></thead>
            <tbody>
              {(data?.leads ?? []).map((l) => (
                <tr key={l.id}>
                  <td>
                    <div className="font-semibold">{l.name ?? l.phone ?? 'No name'}</div>
                    {l.title && <div className="text-[13px] text-[var(--mute)]">{l.title}</div>}
                    {!l.name && <div className="text-[13px] text-[var(--mute)]">No name in the imported file</div>}
                  </td>
                  <td>{l.company ?? '—'}</td>
                  <td className="num">{l.phone ?? '—'}</td>
                  <td className="font-semibold">{STATUS[l.status] ?? 'New'}</td>
                  <td className="num">{l.calls}</td>
                  <td>
                    {l.lastCallAt
                      ? <span style={{ color: l.lastCallAnswered ? 'var(--ok)' : 'var(--mute)' }}>{l.lastCallAnswered ? 'Connected' : 'No answer'} · {ago(l.lastCallAt)}</span>
                      : <span className="text-[var(--mute)]">Not called yet</span>}
                  </td>
                  <td className="text-right">
                    {l.phone && l.status !== 'dnc' && l.status !== 'do_not_call' && (
                      <Link href={`/v2/dialer?lead=${l.id}`} className="btn no-underline" aria-label={`Call ${l.name ?? l.phone}`}>Call</Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!data && !failed && <div className="px-5 py-10 text-center text-sm text-[var(--mute)]">Loading leads…</div>}
      </Card>

      {data && pages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-end gap-3 text-sm">
          <button type="button" className="btn" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>Previous</button>
          <span className="num text-[var(--mute)]">Page {page + 1} of {pages}</span>
          <button type="button" className="btn" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>Next</button>
        </nav>
      )}
    </div>
  );
}
