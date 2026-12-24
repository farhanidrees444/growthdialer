'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bot, MessageSquare, PhoneIncoming, PhoneMissed, PhoneOutgoing, Play, StickyNote, Tag, UserRoundPlus, Voicemail, X, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { dispositionLabel } from '@/components/v2/ui';
import { listName, STATUS } from '@/components/v2/lead-words';
import { addToCalendar } from '@/components/v2/when-field';
import { formatDuration } from '@/lib/v2/call-view';
import { deskWords, saidSomething } from '@/lib/v2/receptionist';
import { callWords, timelineRows, type TimelineItem, type TimelineRow } from '@/lib/v2/timeline';

const PAGE = 15;
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const dayName = (iso: string) => {
  const d = new Date(iso), now = new Date();
  const gap = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000);
  return gap <= 0 ? 'Today' : gap === 1 ? 'Yesterday' : d.toLocaleDateString([], { month: 'short', day: 'numeric', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
};

function looks(x: TimelineRow): { icon: LucideIcon; title: string; tag?: string | null; text?: string | null; bad?: boolean } {
  switch (x.kind) {
    case 'call': return { icon: x.result === 'voicemail' ? Voicemail : x.result === 'missed' ? PhoneMissed : x.direction === 'incoming' ? PhoneIncoming : PhoneOutgoing, title: callWords(x, formatDuration), tag: x.outcome === 'voicemail' ? null : dispositionLabel(x.outcome), text: x.notes || x.summary, bad: x.result === 'missed' };
    case 'tries': return { icon: PhoneOutgoing, title: `You called ${x.count} times, no answer`, text: dayName(x.first) === dayName(x.at) ? null : `${dayName(x.first)} to ${dayName(x.at)}` };
    case 'message': return { icon: Bot, title: 'Your receptionist answered', text: saidSomething(x.summary) ? deskWords(x.summary) : 'They hung up without leaving a message.' };
    case 'text': return { icon: MessageSquare, title: x.direction === 'outgoing' ? (x.failed ? 'You texted, not delivered' : 'You texted') : 'They texted', text: x.body, bad: x.failed };
    case 'note': return { icon: StickyNote, title: 'Note', text: x.body };
    case 'status': return { icon: Tag, title: `Status set to ${STATUS[x.to] ?? x.to}` };
    case 'added': return { icon: UserRoundPlus, title: 'Added to your leads', text: x.list ? `List: ${listName(x.list)}` : null };
  }
}

/** Long texts show three lines until asked for the rest. */
function Long({ text }: { text: string }) {
  const [all, setAll] = useState(false);
  const long = text.length > 190 || text.split('\n').length > 3;
  return <p data-short={long && !all}>{text}{long && <button type="button" className="link" onClick={() => setAll((v) => !v)}>{all ? 'Show less' : 'Show all'}</button>}</p>;
}

/**
 * Everything with one person in one line of time: calls, texts, notes, messages and status changes.
 * With `write`, a note can be added on top. `skip` leaves out the call that is already open on the page;
 * `until` leaves out everything from that moment on, so a live call does not show itself as history.
 */
export function LeadTimeline({ number, leadId, write = false, skip, until, empty = 'Nothing yet. The first call starts this history.' }: { number?: string | null; leadId?: string | null; write?: boolean; skip?: string; until?: number; empty?: string }) {
  const [data, setData] = useState<{ key: string; leadId: string | null; callbackAt: string | null; meetingAt?: string | null; name?: string | null; items: TimelineItem[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const good = /^\+\d{7,15}$/.test(number ?? '');
  const query = leadId ? `lead=${leadId}${good ? `&number=${encodeURIComponent(number!)}` : ''}` : good ? `number=${encodeURIComponent(number!)}` : '';

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!query) return;
    try {
      const res = await fetch(`/api/v2/timeline?${query}`, { credentials: 'same-origin', signal });
      if (!res.ok) throw new Error(String(res.status));
      setData({ key: query, ...((await res.json()) as { leadId: string | null; callbackAt: string | null; meetingAt?: string | null; name?: string | null; items: TimelineItem[] }) });
      setFailed(false);
    } catch { if (!signal?.aborted) setFailed(true); }
  }, [query]);
  useEffect(() => { const stop = new AbortController(); queueMicrotask(() => void load(stop.signal)); return () => stop.abort(); }, [load]);

  const ready = data?.key === query ? data : null;
  const rows = useMemo(() => timelineRows((ready?.items ?? []).filter((x) => x.id !== skip && (!until || new Date(x.at).getTime() < until))), [ready, skip, until]);
  const target = leadId ?? ready?.leadId ?? null;

  const save = async () => {
    const text = note.trim();
    if (!text || saving || !target) return;
    setSaving(true);
    try {
      const res = await fetch('/api/v2/timeline', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lead: target, text }) });
      if (!res.ok) throw new Error(String(res.status));
      setNote('');
      await load();
    } catch { toast.error('We could not save this note. Try again.'); } finally { setSaving(false); }
  };
  const remove = async (id: string, removed = true) => {
    try {
      const res = await fetch('/api/v2/timeline', { method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note: id, removed }) });
      if (!res.ok) throw new Error(String(res.status));
      if (removed) toast('Note removed', { action: { label: 'Undo', onClick: () => void remove(id, false) } });
      void load();
    } catch { toast.error('We could not change this note. Try again.'); }
  };

  return (
    <div className="tl">
      {write && target && (
        <form className="tl-write" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <textarea
            aria-label="Write a note" className="field" rows={note.includes('\n') || note.length > 60 ? 3 : 1} maxLength={2000} value={note} placeholder="Write a note"
            onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void save(); } }}
          />
          {note.trim() && <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save note'}</button>}
        </form>
      )}
      {ready?.meetingAt && <p className="tl-next" data-kind="meeting">Meeting {new Date(ready.meetingAt) < new Date() ? 'was on' : 'on'} {new Date(ready.meetingAt).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
        {new Date(ready.meetingAt) > new Date() && <button type="button" className="link" onClick={() => addToCalendar({ id: ready.leadId ?? 'meeting', at: new Date(ready.meetingAt!), who: ready.name || number || 'a lead', number })}>Add to calendar</button>}</p>}
      {ready?.callbackAt && <p className="tl-next">Call back {new Date(ready.callbackAt) < new Date() ? 'was due' : 'on'} {new Date(ready.callbackAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</p>}
      {failed && !ready ? <p className="mute m-0">We could not load the history. <button type="button" className="link" onClick={() => void load()}>Try again</button></p>
        : !query ? <p className="mute m-0">{empty}</p>
          : !ready ? <div aria-hidden="true">{[60, 45, 70].map((w) => <span key={w} className="skel" style={{ height: 14, width: `${w}%`, marginBottom: 16 }} />)}</div>
            : rows.length === 0 ? <p className="mute m-0">{empty}</p>
              : (
                <ol>
                  {rows.slice(0, shown).map((x, i) => {
                    const { icon: Icon, title, tag, text, bad } = looks(x);
                    const day = dayName(x.at);
                    return (
                      <li key={`${x.kind}${x.id}`} data-kind={x.kind} data-bad={bad}>
                        {(i === 0 || dayName(rows[i - 1].at) !== day) && <h4>{day}</h4>}
                        <div className="tl-row">
                          <Icon size={16} aria-hidden="true" />
                          <div className="tl-main">
                            <div className="tl-head"><b>{x.kind === 'call' ? <Link href={`/v2/calls?call=${x.id}`}>{title}</Link> : title}</b>{tag && <span>{tag}</span>}{x.kind === 'call' && x.recorded && <Play size={12} aria-label="Has a recording" />}</div>
                            {text && <Long text={text} />}
                          </div>
                          {x.kind === 'note' && <button type="button" className="tl-x" aria-label="Remove this note" title="Remove this note" onClick={() => void remove(x.id)}><X size={14} aria-hidden="true" /></button>}
                          <time className="num" dateTime={x.at}>{clock(x.at)}</time>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
      {rows.length > shown && <button type="button" className="btn btn-sm" onClick={() => setShown((n) => n + 30)}>Show older ({rows.length - shown})</button>}
    </div>
  );
}
