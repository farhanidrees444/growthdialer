'use client';

import { useCallback, useEffect, useState } from 'react';
import { Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { splitNotes } from '@/lib/v2/timeline';
import { LeadDrawer, StatusTag, listName, sendLead, type LeadLite } from '@/components/v2/lead';

/** The lead behind a number: undefined while looking, null when nobody has it. */
export function useLeadFor(number: string | null | undefined): { lead: LeadLite | null | undefined; again: () => void } {
  const [found, setFound] = useState<{ number: string; lead: LeadLite | null } | null>(null);
  const digits = (number ?? '').replace(/\D/g, '');
  const usable = digits.length >= 8;
  const look = useCallback((signal?: AbortSignal) => {
    if (!usable) return;
    void fetch(`/api/v2/leads?page=0&q=${digits.slice(-10)}`, { credentials: 'same-origin', signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { leads?: LeadLite[] } | null) => { if (!signal?.aborted) setFound({ number: digits, lead: d?.leads?.find((l) => (l.phone ?? '').replace(/\D/g, '') === digits) ?? null }); })
      .catch(() => undefined);
  }, [digits, usable]);
  useEffect(() => { const stop = new AbortController(); look(stop.signal); return () => stop.abort(); }, [look]);
  return { lead: !usable ? null : found?.number === digits ? found.lead : undefined, again: () => look() };
}

/** What we know about the person on the other side: who they are, where they stand, and your notes. Edit opens the lead. */
export function PersonCard({ number, onChanged }: { number: string | null | undefined; onChanged?: () => void }) {
  const { lead, again } = useLeadFor(number);
  const [open, setOpen] = useState(false);
  if (lead === undefined) return <div aria-hidden="true"><span className="skel" style={{ height: 14, width: '45%' }} /><span className="skel" style={{ height: 14, width: '60%', marginTop: 12 }} /></div>;
  if (!lead) return null;
  const own = splitNotes(lead.notes).own;
  const facts: Array<[string, React.ReactNode]> = [
    ['Status', <StatusTag key="s" status={lead.status} />],
    ...(lead.title || lead.company ? [['Works at', [lead.title, lead.company].filter(Boolean).join(', ')] as [string, React.ReactNode]] : []),
    ...(lead.email ? [['Email', lead.email] as [string, React.ReactNode]] : []),
    ...(lead.status === 'callback' && lead.callbackAt ? [['Call back', new Date(lead.callbackAt).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })] as [string, React.ReactNode]] : []),
    ...(lead.list ? [['List', listName(lead.list)] as [string, React.ReactNode]] : []),
  ];
  return (
    <div>
      <div className="block-head"><h3 className="h15 flex-1">About them</h3><button type="button" className="btn btn-sm btn-ghost" style={{ color: 'var(--violet)' }} onClick={() => setOpen(true)}><Pencil size={14} aria-hidden="true" />Edit</button></div>
      <dl className="facts facts-tight">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {own && <p className="d-text whitespace-pre-line person-notes">{own}</p>}
      <LeadDrawer
        lead={open ? lead : null} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); toast('Saved'); again(); onChanged?.(); }}
        onDelete={async (id) => { const r = await sendLead('POST', { action: 'delete', ids: [id] }); if (!r.ok) { toast.error(r.error); return; } setOpen(false); toast('Lead deleted'); again(); onChanged?.(); }}
      />
    </div>
  );
}
