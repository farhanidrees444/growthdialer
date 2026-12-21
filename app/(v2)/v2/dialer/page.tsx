'use client';

import { useCallback, useEffect, useState } from 'react';
import { Card, PageHeader } from '@/components/v2/ui';
import { usePhone } from '@/components/v2/phone';
import { endText, talkSeconds } from '@/lib/v2/engine/machine';
import { formatDuration } from '@/lib/v2/call-view';

interface Lead { id: string; name: string | null; company: string | null; title: string | null; phone: string | null; status: string }

/** The call this page is taking notes for. It outlives the floating call card. */
interface Session {
  key: number;
  number: string;
  direction: 'incoming' | 'outgoing';
  leadName: string | null;
  /** True once this call is tied to a lead. */
  known: boolean;
  phase: 'ringing' | 'dialing' | 'active' | 'held' | 'ended';
  outcome: string | null;
  talked: number;
}

const RESULTS: Array<{ key: string; label: string }> = [
  { key: 'interested', label: 'Interested' },
  { key: 'meeting_booked', label: 'Meeting booked' },
  { key: 'callback', label: 'Call back' },
  { key: 'voicemail', label: 'Left voicemail' },
  { key: 'gatekeeper', label: 'Gatekeeper' },
  { key: 'not_interested', label: 'Not interested' },
  { key: 'wrong_number', label: 'Wrong number' },
  { key: 'dnc', label: 'Do not call' },
];

/** Power dialing: a fixed list of leads, called one after another. */
interface Power {
  queue: Lead[];
  index: number;
  /** 'dialing' while the next call is being placed, 'on_call' once it is placed. */
  stage: 'dialing' | 'on_call';
  /** The call that was on screen when this one was placed, so an old ended call never moves the list on. */
  fromKey: number | null;
  paused: boolean;
  note: string | null;
  /** True when the note is about a call that could not be placed, so it can be tried again. */
  retry: boolean;
  /** Calls in a row that ended within a few seconds. Three of them pause the list. */
  quick: number;
  finished: boolean;
}
const POWER_LISTS: Array<[string, string]> = [
  ['new', 'New leads'], ['contacted', 'Contacted, not reached a result'], ['callback', 'Callbacks'], ['interested', 'Interested'], ['', 'All leads'],
];
const NEVER_DIAL = new Set(['dnc', 'do_not_call', 'not_interested', 'wrong_number']);
const GAP_SECONDS = 4;

const PHASE_TEXT: Record<Session['phase'], string> = {
  ringing: 'Incoming call', dialing: 'Calling…', active: 'Connected', held: 'On hold', ended: 'Call ended',
};

export default function DialerPage() {
  const { state, dial, findCallRecord } = usePhone();
  const call = state.call;

  const [number, setNumber] = useState('');
  const [lead, setLead] = useState<Lead | null>(null);
  const [dialError, setDialError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [leadsFailed, setLeadsFailed] = useState(false);

  const [session, setSession] = useState<Session | null>(null);
  const [notes, setNotes] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [callbackAt, setCallbackAt] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveState, setSaveState] = useState<{ ok: boolean; text: string } | null>(null);
  const [newName, setNewName] = useState('');
  const [newCompany, setNewCompany] = useState('');
  const [leadSaving, setLeadSaving] = useState(false);
  const [leadState, setLeadState] = useState<{ ok: boolean; text: string } | null>(null);

  const [power, setPower] = useState<Power | null>(null);
  const [powerList, setPowerList] = useState('new');
  const [powerLoading, setPowerLoading] = useState(false);
  const [powerError, setPowerError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);

  // Follow the engine's call. A new call starts a fresh wrap-up; the same call updates it.
  if (call && call.startedAt !== session?.key) {
    setSession({
      key: call.startedAt, number: call.number, direction: call.direction,
      leadName: call.direction === 'outgoing' && lead && lead.phone === number ? lead.name : call.name,
      known: Boolean(call.direction === 'outgoing' && lead && lead.phone === number),
      phase: call.phase, outcome: null, talked: 0,
    });
    setNotes('');
    setResult(null);
    setCallbackAt('');
    setSaveState(null);
    setNewName('');
    setNewCompany('');
    setLeadState(null);
  } else if (call && session && call.phase !== session.phase) {
    setSession({
      ...session,
      phase: call.phase,
      outcome: call.phase === 'ended' ? endText(call.endReason) : null,
      talked: call.phase === 'ended' ? talkSeconds(call, call.endedAt ?? call.startedAt) : 0,
    });
  }

  useEffect(() => {
    const timer = window.setTimeout(() => setQ(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadLeads = useCallback(async () => {
    try {
      const res = await fetch(`/api/v2/leads?page=0&q=${encodeURIComponent(q)}`, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { leads: Lead[] };
      setLeads(data.leads.filter((l) => l.phone));
      setLeadsFailed(false);
    } catch {
      setLeadsFailed(true);
    }
  }, [q]);
  useEffect(() => { queueMicrotask(() => void loadLeads()); }, [loadLeads]);

  // Opened from a lead's Call button: fill in that lead. The call still starts with the Call button.
  useEffect(() => {
    // Opened from Inbox "Call back": the number is handed over once, not put in the address.
    try {
      const handed = sessionStorage.getItem('gd_v2_dial_number');
      if (handed) {
        sessionStorage.removeItem('gd_v2_dial_number');
        if (/^\+?\d{7,15}$/.test(handed)) queueMicrotask(() => setNumber(handed));
      }
    } catch { /* ignore */ }
    const id = new URLSearchParams(window.location.search).get('lead');
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return;
    let cancelled = false;
    void fetch(`/api/v2/leads?page=0&id=${id}`, { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { leads?: Lead[] } | null) => {
        const found = data?.leads?.[0];
        if (cancelled || !found?.phone) return;
        setLead(found);
        setNumber(found.phone);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  const live = Boolean(call && call.phase !== 'ended');

  const startCall = async (e: React.FormEvent) => {
    e.preventDefault();
    const to = number.trim();
    if (!to || busy || live) return;
    setBusy(true);
    setDialError(null);
    const outcome = await dial(to, lead && lead.phone === to ? lead.id : null);
    if (!outcome.ok) setDialError(outcome.error);
    setBusy(false);
  };

  // ── Power dialing ──────────────────────────────────────────────
  const dialAt = useCallback(async (queue: Lead[], index: number, fromKey: number | null) => {
    const target = queue[index];
    if (!target?.phone) {
      setPower((p) => (p ? { ...p, index: queue.length, stage: 'dialing', paused: true, finished: true, note: null } : p));
      return;
    }
    setPower((p) => (p ? { ...p, index, stage: 'dialing', fromKey, note: null, retry: false, finished: false } : p));
    setLead(target);
    setNumber(target.phone);
    setDialError(null);
    const outcome = await dial(target.phone, target.id);
    setPower((p) => {
      if (!p || p.index !== index) return p;
      return outcome.ok ? { ...p, stage: 'on_call' } : { ...p, paused: true, retry: true, note: `This lead was not called: ${outcome.error}` };
    });
  }, [dial]);

  const startPower = async () => {
    if (powerLoading || live) return;
    setPowerLoading(true);
    setPowerError(null);
    try {
      const queue: Lead[] = [];
      for (let page = 0; page < 4; page += 1) {
        const res = await fetch(`/api/v2/leads?page=${page}&q=&status=${powerList}&sort=oldest`, { credentials: 'same-origin' });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { leads: Lead[]; total: number; pageSize: number };
        queue.push(...data.leads.filter((l) => l.phone && !NEVER_DIAL.has(l.status)));
        if ((page + 1) * data.pageSize >= data.total) break;
      }
      if (queue.length === 0) {
        setPowerError('There are no leads to call in this list. Pick another list or import leads.');
        return;
      }
      const fromKey = session?.key ?? null;
      setPower({ queue, index: 0, stage: 'dialing', fromKey, paused: false, note: null, retry: false, quick: 0, finished: false });
      void dialAt(queue, 0, fromKey);
    } catch {
      setPowerError('We could not load your leads. Check your connection and try again.');
    } finally {
      setPowerLoading(false);
    }
  };

  const nextLead = () => {
    if (!power || live) return;
    setCountdown(null);
    setPower({ ...power, paused: false, quick: 0 });
    void dialAt(power.queue, power.index + 1, session?.key ?? null);
  };
  const retryLead = () => {
    if (!power || live) return;
    setPower({ ...power, paused: false, quick: 0 });
    void dialAt(power.queue, power.index, session?.key ?? null);
  };

  const powerCall = Boolean(power && power.stage === 'on_call' && session && session.key !== power.fromKey && session.direction === 'outgoing');
  const powerEnded = powerCall && session?.phase === 'ended';
  const resultSaved = Boolean(saveState?.ok && result);
  const untouched = !result && !notes.trim();
  // Move on by itself: nobody picked up and nothing is being written, or the result was saved.
  const readyForNext = Boolean(power && !power.paused && powerEnded && !live && (resultSaved || ((session?.talked ?? 0) === 0 && untouched)));

  // A call that ends within three seconds usually means a line problem, not a person.
  const instant = Boolean(call && call.endedAt && call.endedAt - call.startedAt < 3000);
  const powerQueue = power?.queue ?? null;
  const powerIndex = power?.index ?? 0;
  const powerQuick = power?.quick ?? 0;
  const sessionKey = session?.key ?? null;

  useEffect(() => {
    if (!readyForNext || !powerQueue) return;
    const queue = powerQueue, index = powerIndex, quick = powerQuick, key = sessionKey;
    const started = Date.now();
    const timer = window.setInterval(() => {
      const left = GAP_SECONDS - Math.floor((Date.now() - started) / 1000);
      if (left > 0) { setCountdown(left); return; }
      window.clearInterval(timer);
      setCountdown(null);
      if (instant && quick >= 2) {
        setPower((p) => (p ? { ...p, paused: true, quick: 0, retry: false, note: 'Three calls in a row ended at once, so power dialing paused. Check your line, then resume.' } : p));
        return;
      }
      setPower((p) => (p ? { ...p, quick: instant ? quick + 1 : 0 } : p));
      void dialAt(queue, index + 1, key);
    }, 250);
    return () => window.clearInterval(timer);
  }, [readyForNext, powerQueue, powerIndex, powerQuick, instant, sessionKey, dialAt]);

  const pick = (l: Lead) => {
    setLead(l);
    setNumber(l.phone ?? '');
    setDialError(null);
  };

  // The call is registered a moment after it starts; try a few times.
  const recordId = async (): Promise<string | null> => {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const id = await findCallRecord();
      if (id) return id;
      await new Promise((resolve) => window.setTimeout(resolve, 1200));
    }
    return null;
  };

  const saveLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || leadSaving || !newName.trim()) return;
    setLeadSaving(true);
    setLeadState(null);
    try {
      const id = await recordId();
      if (!id) throw new Error('not found');
      const res = await fetch('/api/v2/calls/save-lead', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ callId: id, name: newName.trim(), company: newCompany.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { name?: string; existed?: boolean; error?: string };
      if (!res.ok) {
        setLeadState({ ok: false, text: res.status === 400 && data.error ? data.error : 'We could not save this lead. Try again.' });
        return;
      }
      setSession({ ...session, leadName: data.name ?? newName.trim(), known: true });
      setLeadState({ ok: true, text: data.existed ? `This number already belongs to ${data.name}. The call is now on that lead.` : 'Saved as a lead. This call is on the lead.' });
      void loadLeads();
    } catch {
      setLeadState({ ok: false, text: 'We could not save this lead. Check your connection and try again.' });
    } finally {
      setLeadSaving(false);
    }
  };

  const save = async () => {
    if (!session || saving || (!result && !notes.trim())) return;
    if (result === 'callback' && !callbackAt) {
      setSaveState({ ok: false, text: 'Choose a date and time for the call back.' });
      return;
    }
    setSaving(true);
    setSaveState(null);
    try {
      const id = await recordId();
      if (!id) throw new Error('not found');
      const res = result
        ? await fetch(`/api/calls/${id}/disposition`, {
            method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              disposition: result,
              notes: notes.trim() || undefined,
              callback_at: result === 'callback' ? new Date(callbackAt).toISOString() : undefined,
            }),
          })
        : await fetch(`/api/calls/${id}/notes`, {
            method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ notes: notes.trim() }),
          });
      if (!res.ok) throw new Error(String(res.status));
      setSaveState({ ok: true, text: result ? 'Saved. Notes and call result are on this call.' : 'Notes saved. Pick a call result when the call ends.' });
    } catch {
      setSaveState({ ok: false, text: 'We could not save this yet. Check your connection and try again.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Dialer" sub="Call one person, or let power dialing call your list one after another. Write notes while you talk, then pick the call result." />

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-1 basis-[340px] flex-col gap-6">
          <Card className="p-5">
            <h2 className="m-0 text-base font-semibold">Power dialing</h2>
            {!power ? (
              <>
                <div className="mt-1 text-[13px] text-[var(--mute)]">
                  Calls your leads one after another. If nobody picks up, the next lead is called. After a conversation, save the result and the next lead is called.
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <label htmlFor="power-list" className="sr-only">Leads to call</label>
                  <select id="power-list" value={powerList} onChange={(e) => { setPowerList(e.target.value); setPowerError(null); }} className="min-h-11 rounded-lg border border-[var(--line)] bg-white px-3 text-sm">
                    {POWER_LISTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                  <button type="button" className="btn btn-primary" onClick={() => void startPower()} disabled={powerLoading || live || state.line !== 'ready'}>
                    {powerLoading ? 'Loading leads…' : 'Start power dialing'}
                  </button>
                </div>
                {powerError && <div role="alert" className="mt-2 text-[13px] text-[var(--bad)]">{powerError}</div>}
              </>
            ) : (
              <>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <div className="min-w-0 flex-1 basis-40">
                    <div className="font-semibold">
                      {power.finished ? 'List finished' : <>Lead <span className="num">{Math.min(power.index + 1, power.queue.length)}</span> of <span className="num">{power.queue.length}</span></>}
                    </div>
                    {!power.finished && power.queue[power.index] && (
                      <div className="truncate text-[13px] text-[var(--mute)]">{power.queue[power.index].name ?? power.queue[power.index].phone}</div>
                    )}
                  </div>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--line)]" aria-hidden>
                  <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${Math.round((Math.min(power.index + (power.finished ? 0 : 1), power.queue.length) / power.queue.length) * 100)}%` }} />
                </div>
                <div role="status" className="mt-2 text-[13px]" style={{ color: power.note ? 'var(--bad)' : 'var(--mute)' }}>
                  {power.finished ? 'Every lead in this list was called. Start again to call another list.'
                    : power.note ? power.note
                    : power.paused ? 'Paused. No new call starts until you resume.'
                    : readyForNext ? `Next call in ${countdown ?? GAP_SECONDS}…`
                    : live ? (session?.direction === 'incoming' ? 'An incoming call is on. Power dialing waits.' : 'On a call.')
                    : powerEnded ? 'Save the call result and the next lead is called.'
                    : power.stage === 'dialing' ? 'Starting the call…'
                    : 'Waiting. Press Next lead to carry on.'}
                </div>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  {!power.finished && (power.paused
                    ? (power.retry
                        ? <button type="button" className="btn" onClick={retryLead} disabled={live}>Try this lead again</button>
                        : <button type="button" className="btn btn-primary" onClick={nextLead} disabled={live}>Resume</button>)
                    : <button type="button" className="btn" onClick={() => { setCountdown(null); setPower({ ...power, paused: true }); }}>Pause</button>)}
                  {!power.finished && <button type="button" className="btn" onClick={nextLead} disabled={live || power.stage === 'dialing' && !power.paused}>Next lead</button>}
                  <button type="button" className="btn" onClick={() => { setCountdown(null); setPower(null); }}>{power.finished ? 'Close' : 'Stop'}</button>
                </div>
              </>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="m-0 text-base font-semibold">Who are you calling?</h2>
            <form onSubmit={startCall} className="mt-3 flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1 basis-52">
                <label htmlFor="dialer-number" className="sr-only">Phone number</label>
                <input
                  id="dialer-number"
                  type="tel"
                  inputMode="tel"
                  value={number}
                  onChange={(e) => { setNumber(e.target.value); setDialError(null); }}
                  placeholder="+1 555 123 4567"
                  className="num min-h-11 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
                />
                {lead && lead.phone === number && (
                  <div className="mt-1.5 text-[13px] text-[var(--mute)]">
                    {lead.name ?? 'No name'}{lead.company ? ` · ${lead.company}` : ''}
                  </div>
                )}
              </div>
              <button type="submit" className="btn btn-primary" disabled={busy || live || state.line !== 'ready' || !number.trim()}>
                {busy ? 'Checking…' : 'Call'}
              </button>
            </form>
            {dialError && <div role="alert" className="mt-2 text-[13px] text-[var(--bad)]">{dialError}</div>}
            {state.line !== 'ready' && !dialError && (
              <div className="mt-2 text-[13px] text-[var(--mute)]">Your line is connecting. You can call in a moment.</div>
            )}
          </Card>

          <Card className="overflow-hidden" delay={0.05}>
            <div className="flex flex-wrap items-center gap-3 px-5 pt-5">
              <h2 className="m-0 flex-1 text-base font-semibold">Your leads</h2>
              <label htmlFor="dialer-search" className="sr-only">Search leads</label>
              <input
                id="dialer-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, company or number"
                className="min-h-11 w-full max-w-xs rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
              />
            </div>
            {leadsFailed && !leads ? (
              <div role="alert" className="flex flex-wrap items-center gap-3 px-5 py-5 text-sm">
                <span className="flex-1">We could not load your leads.</span>
                <button type="button" className="btn" onClick={() => void loadLeads()}>Try again</button>
              </div>
            ) : leads && leads.length === 0 ? (
              <div className="px-5 py-8 text-sm text-[var(--mute)]">
                {q ? 'No lead matches your search.' : 'No leads with a phone number yet. You can still type a number above.'}
              </div>
            ) : (
              <ul className="m-0 mt-3 max-h-[420px] list-none overflow-y-auto p-0">
                {(leads ?? []).map((l) => {
                  const chosen = lead?.id === l.id && number === l.phone;
                  return (
                    <li key={l.id} className="border-t border-[var(--line)]">
                      <button
                        type="button"
                        onClick={() => pick(l)}
                        aria-pressed={chosen}
                        className={`flex min-h-14 w-full flex-wrap items-center gap-x-3 px-5 py-2.5 text-left text-sm ${chosen ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg)]'}`}
                      >
                        <span className="min-w-0 flex-1 basis-40">
                          <span className="block truncate font-semibold">{l.name ?? 'No name'}</span>
                          {l.company && <span className="block truncate text-[13px] text-[var(--mute)]">{l.company}</span>}
                        </span>
                        <span className="num text-[var(--mute)]">{l.phone}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <Card className="min-w-0 flex-1 basis-[340px] p-5" delay={0.1}>
          <h2 className="m-0 text-base font-semibold">This call</h2>
          {!session ? (
            <div className="mt-3 text-sm text-[var(--mute)]">
              Start a call and this is where you write notes and pick the call result. Incoming calls show here too.
            </div>
          ) : (
            <div className="mt-3 flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <div className="min-w-0 flex-1 basis-40">
                  <div className="truncate font-semibold">{session.leadName ?? session.number}</div>
                  {session.leadName && <div className="num text-[13px] text-[var(--mute)]">{session.number}</div>}
                </div>
                <div role="status" className="text-sm font-semibold" style={{ color: session.phase === 'active' ? 'var(--ok)' : 'var(--mute)' }}>
                  {session.phase === 'ended'
                    ? `${session.outcome ?? 'Call ended'}${session.talked > 0 ? ` · ${formatDuration(session.talked)}` : ''}`
                    : PHASE_TEXT[session.phase]}
                </div>
              </div>

              {!session.known && /^\+\d{7,15}$/.test(session.number) && (
                <form onSubmit={saveLead} className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-3.5">
                  <div className="text-[13px] font-semibold">This number is not in your leads</div>
                  <div className="mt-2 flex flex-wrap gap-2.5">
                    <div className="min-w-0 flex-1 basis-36">
                      <label htmlFor="new-lead-name" className="sr-only">Name</label>
                      <input id="new-lead-name" value={newName} onChange={(e) => { setNewName(e.target.value); setLeadState(null); }} placeholder="Name" autoComplete="off" className="min-h-11 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm" />
                    </div>
                    <div className="min-w-0 flex-1 basis-36">
                      <label htmlFor="new-lead-company" className="sr-only">Company (optional)</label>
                      <input id="new-lead-company" value={newCompany} onChange={(e) => setNewCompany(e.target.value)} placeholder="Company (optional)" autoComplete="off" className="min-h-11 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm" />
                    </div>
                    <button type="submit" className="btn" disabled={leadSaving || !newName.trim()}>{leadSaving ? 'Saving…' : 'Save as lead'}</button>
                  </div>
                  {leadState && !leadState.ok && <div role="alert" className="mt-2 text-[13px] text-[var(--bad)]">{leadState.text}</div>}
                </form>
              )}
              {leadState?.ok && <div role="status" className="text-[13px] text-[var(--ok)]">{leadState.text}</div>}

              <div>
                <label htmlFor="dialer-notes" className="text-[13px] font-semibold">Notes</label>
                <textarea
                  id="dialer-notes"
                  value={notes}
                  onChange={(e) => { setNotes(e.target.value.slice(0, 5000)); setSaveState(null); }}
                  rows={6}
                  placeholder="What did they say? What is the next step?"
                  className="mt-1.5 w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2.5 text-sm"
                />
              </div>

              <fieldset className="m-0 border-0 p-0" disabled={session.phase !== 'ended'}>
                <legend className="p-0 text-[13px] font-semibold">Call result</legend>
                {session.phase !== 'ended' && (
                  <div className="mt-1 text-[13px] text-[var(--mute)]">You can pick the result when the call ends.</div>
                )}
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {RESULTS.map((r) => (
                    <button
                      key={r.key}
                      type="button"
                      aria-pressed={result === r.key}
                      onClick={() => { setResult(result === r.key ? null : r.key); setSaveState(null); }}
                      className={`min-h-11 rounded-lg border px-3.5 text-sm ${result === r.key ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]' : 'border-[var(--line)] bg-white font-medium hover:bg-[var(--bg)]'} disabled:opacity-50`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              {result === 'callback' && (
                <div>
                  <label htmlFor="dialer-callback" className="text-[13px] font-semibold">Call back on</label>
                  <input
                    id="dialer-callback"
                    type="datetime-local"
                    value={callbackAt}
                    onChange={(e) => { setCallbackAt(e.target.value); setSaveState(null); }}
                    className="mt-1.5 min-h-11 w-full max-w-xs rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saving || (!result && !notes.trim())}>
                  {saving ? 'Saving…' : result ? 'Save notes and result' : 'Save notes'}
                </button>
                {saveState && (
                  <div role={saveState.ok ? 'status' : 'alert'} className="text-[13px]" style={{ color: saveState.ok ? 'var(--ok)' : 'var(--bad)' }}>
                    {saveState.text}
                  </div>
                )}
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
