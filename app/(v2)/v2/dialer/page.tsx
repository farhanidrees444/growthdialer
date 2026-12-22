'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Grid3x3, Mic, MicOff, Pause, Phone, PhoneOff, Play, SkipForward, X } from 'lucide-react';
import Link from 'next/link';
import { Badge, PageHeader, SearchField, SkeletonRows, RESULT_STYLE, dayTime } from '@/components/v2/ui';
import { NextStep } from '@/components/v2/templates';
import { useCalls } from '@/components/v2/use-calls';
import { useNav } from '@/components/v2/nav-context';
import { usePhone } from '@/components/v2/phone';
import { keysBlocked } from '@/components/v2/nav-context';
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
  /** True once this call was counted as a conversation in the session totals. */
  reached: boolean;
}
interface Leg { id: string; lead_id: string | null; lead_name: string | null; phone: string; status: string; is_winner: boolean; batch_number: number; call_id: string | null }
interface Parallel {
  id: string; status: string; dialed: number; connects: number; legs: Leg[];
  paused: boolean; finished: boolean; note: string | null;
}
const LEG_OPEN = new Set(['dialing', 'ringing', 'answered', 'connected']);
const LEG_TEXT: Record<string, string> = {
  dialing: 'Calling', ringing: 'Ringing', answered: 'Picked up', connected: 'Connected', no_answer: 'No answer',
  busy: 'Busy', failed: 'Did not connect', canceled: 'Stopped', voicemail: 'Voicemail',
};
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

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

/**
 * The moment before a conversation: every ringing line runs into "You".
 * It draws one lane per real call, up to five, so it is ready for calling several people at once.
 */
function RingingLines({ lanes, incoming }: { lanes: Array<{ key: string; name: string; sub: string; time: string; state?: string; over?: boolean }>; incoming: boolean }) {
  const shown = lanes.slice(0, 5);
  const LANE = 76;
  const height = Math.max(LANE, shown.length * LANE);
  return (
    <div className="lines" role="status" aria-label={`${shown.length} ${shown.length === 1 ? 'line' : 'lines'} ringing`}>
      <div className="lanes">
        {shown.map((l) => (
          <div key={l.key} className="lane" data-over={l.over ? 'true' : undefined} style={{ height: LANE }}>
            <div className="min-w-0 flex-1">
              <div className="lane-name">{l.name}</div>
              {l.sub && <div className="truncate text-[13px] text-[var(--mute)]">{l.sub}</div>}
            </div>
            <div className="text-right">
              <div className="font-semibold">{l.state ?? (incoming ? 'Calling you' : 'Ringing')}</div>
              <div className="num text-[13px] text-[var(--mute)]">{l.time}</div>
            </div>
          </div>
        ))}
      </div>
      <svg className="wires" viewBox={`0 0 120 ${height}`} preserveAspectRatio="none" aria-hidden="true" style={{ height }}>
        {shown.map((l, i) => {
          const y = i * LANE + LANE / 2;
          return <path key={l.key} data-over={l.over ? 'true' : undefined} d={`M0 ${y} C 70 ${y}, 50 ${height / 2}, 120 ${height / 2}`} />;
        })}
      </svg>
      <div className="you" style={{ height }}><span>You</span></div>
    </div>
  );
}

export default function DialerPage() {
  const { state, dial, findCallRecord, answer, decline, hangup, toggleMute, toggleHold, sendDigit, setAutoAnswer, callerId } = usePhone();
  const call = state.call;
  const { calls: allCalls } = useCalls(14);
  const { openKeys } = useNav();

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
  const [stats, setStats] = useState({ dials: 0, reached: 0, meetings: 0 });
  // Your numbers and how much of today's limit each has used. Read again whenever a call ends.
  const [myNumbers, setMyNumbers] = useState<Array<{ id: string; phone: string; today: number; cap: number; main: boolean }> | null>(null);
  const loadNumbers = useCallback(async () => {
    try {
      const res = await fetch('/api/numbers/list', { credentials: 'same-origin' });
      if (!res.ok) return;
      const json = (await res.json()) as { numbers?: Array<{ id: string; phone_number: string; is_default?: boolean; status?: string; stats?: { calls_today?: number; daily_cap?: number } }> };
      setMyNumbers((json.numbers ?? []).filter((n) => !n.status || n.status === 'active').map((n) => ({
        id: n.id, phone: n.phone_number, today: n.stats?.calls_today ?? 0, cap: n.stats?.daily_cap ?? 100, main: Boolean(n.is_default),
      })));
    } catch { /* the block stays as it was */ }
  }, []);
  // Calling several people at once: the server places the calls and connects the first person who picks up.
  const [lines, setLines] = useState(1);
  const [par, setPar] = useState<Parallel | null>(null);
  const parBusy = useRef(false);
  const parAdvanced = useRef<string>('');
  const [dismissed, setDismissed] = useState<number | null>(null);
  const [keypad, setKeypad] = useState(false);
  const [now, setNow] = useState(0);
  const notesRef = useRef<HTMLTextAreaElement>(null);

  // Follow the engine's call. A new call starts a fresh wrap-up; the same call updates it.
  if (call && call.startedAt !== session?.key && call.startedAt !== dismissed) {
    setSession({
      key: call.startedAt, number: call.number, direction: call.direction,
      leadName: call.direction === 'outgoing' && lead && lead.phone === number ? lead.name : call.name,
      known: Boolean(call.direction === 'outgoing' && lead && lead.phone === number),
      phase: call.phase, outcome: null, talked: 0, reached: call.phase === 'active',
    });
    if (call.direction === 'outgoing') setStats((v) => ({ ...v, dials: v.dials + 1 }));
    setKeypad(false);
    setNotes('');
    setResult(null);
    setCallbackAt('');
    setSaveState(null);
    setNewName('');
    setNewCompany('');
    setLeadState(null);
  } else if (call && session && call.phase !== session.phase) {
    if (call.phase === 'active' && !session.reached) setStats((v) => ({ ...v, reached: v.reached + 1 }));
    setSession({
      ...session,
      reached: session.reached || call.phase === 'active',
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

  // ── Calling several lines at once ──────────────────────────────
  const parCall = async (path: string, body?: unknown) => {
    const res = await fetch(`/api/dialer/parallel-session/${path}`, {
      method: body === undefined && !path.includes('/') ? 'GET' : 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as { session?: { id: string; status: string; total_dialed?: number; total_connects?: number }; legs?: Leg[]; leads_dialed?: number; error?: string; code?: string };
    return { ok: res.ok, status: res.status, json };
  };
  const applyPar = (json: { session?: { id: string; status: string; total_dialed?: number; total_connects?: number }; legs?: Leg[] }) => {
    if (!json.session) return;
    const sess = json.session;
    setPar((p) => ({
      id: sess.id, status: sess.status, dialed: sess.total_dialed ?? p?.dialed ?? 0, connects: sess.total_connects ?? p?.connects ?? 0,
      legs: json.legs && json.legs.length ? json.legs : p?.legs ?? [], paused: p?.paused ?? false, finished: p?.finished ?? false, note: p?.note ?? null,
    }));
  };
  const startParallel = async () => {
    if (powerLoading || live) return;
    setPowerLoading(true); setPowerError(null);
    try {
      setAutoAnswer(true);
      const r = await parCall('start', { lines_count: lines, amd_enabled: true, vm_drop_enabled: true, queue_config: { tab: 'queue', sort: 'priority' } });
      if (!r.ok || !r.json.session) {
        setAutoAnswer(false);
        setPowerError(r.status === 429 && r.json.error ? r.json.error : r.status === 402 || r.status === 403 ? 'Your plan does not allow calling several lines right now.' : 'We could not start calling. Try again in a moment.');
        return;
      }
      parAdvanced.current = '';
      setPar({ id: r.json.session.id, status: r.json.session.status, dialed: r.json.session.total_dialed ?? 0, connects: 0, legs: r.json.legs ?? [], paused: false, finished: (r.json.legs ?? []).length === 0, note: (r.json.legs ?? []).length === 0 ? 'There is nobody to call in your queue.' : null });
    } catch {
      setAutoAnswer(false);
      setPowerError('We could not start calling. Check your connection and try again.');
    } finally {
      setPowerLoading(false);
    }
  };
  const nextBatch = useCallback(async (id: string, exclude: string[]) => {
    if (parBusy.current) return;
    parBusy.current = true;
    try {
      const res = await fetch(`/api/dialer/parallel-session/${id}/batch`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ exclude_lead_ids: exclude }) });
      const json = (await res.json().catch(() => ({}))) as { session?: { id: string; status: string; total_dialed?: number; total_connects?: number }; legs?: Leg[]; leads_dialed?: number; error?: string };
      if (!res.ok) { setPar((p) => (p ? { ...p, paused: true, note: res.status === 429 && json.error ? json.error : 'The next calls could not start. Press Resume to try again.' } : p)); return; }
      if ((json.leads_dialed ?? 0) === 0) { setPar((p) => (p ? { ...p, finished: true, note: 'Everyone in your queue was called.' } : p)); return; }
      setPar((p) => (p && json.session ? { ...p, status: json.session.status, dialed: json.session.total_dialed ?? p.dialed, connects: json.session.total_connects ?? p.connects, legs: [...(json.legs ?? []), ...p.legs], note: null } : p));
    } catch {
      setPar((p) => (p ? { ...p, paused: true, note: 'The next calls could not start. Check your connection, then press Resume.' } : p));
    } finally {
      parBusy.current = false;
    }
  }, []);
  const stopParallel = () => {
    if (!par) return;
    setAutoAnswer(false);
    void fetch(`/api/dialer/parallel-session/${par.id}/end`, { method: 'POST', credentials: 'same-origin', keepalive: true }).catch(() => undefined);
    setPar(null);
  };
  const pauseParallel = (paused: boolean) => {
    if (!par) return;
    void fetch(`/api/dialer/parallel-session/${par.id}/${paused ? 'pause' : 'resume'}`, { method: 'POST', credentials: 'same-origin' }).catch(() => undefined);
    setPar({ ...par, paused, note: null });
    if (!paused) parAdvanced.current = '';
  };

  const parId = par?.id ?? null;
  const parLive = Boolean(par && !par.finished);
  // Ask the server where each line stands, about once a second.
  useEffect(() => {
    if (!parId || !parLive) return undefined;
    const timer = window.setInterval(() => {
      void fetch(`/api/dialer/parallel-session/${parId}`, { credentials: 'same-origin' })
        .then((res) => (res.ok ? res.json() : null))
        .then((json: { session?: { id: string; status: string; total_dialed?: number; total_connects?: number }; legs?: Leg[] } | null) => { if (json) applyPar(json); })
        .catch(() => undefined);
    }, 1200);
    return () => window.clearInterval(timer);
  }, [parId, parLive]);
  // Leaving the page ends the session, so no calls keep going without you.
  useEffect(() => () => {
    if (parId) { setAutoAnswer(false); void fetch(`/api/dialer/parallel-session/${parId}/end`, { method: 'POST', credentials: 'same-origin', keepalive: true }).catch(() => undefined); }
  }, [parId, setAutoAnswer]);

  const batchNo = par?.legs.reduce((m, l) => Math.max(m, l.batch_number), 0) ?? 0;
  const batchLegs = par ? par.legs.filter((l) => l.batch_number === batchNo) : [];
  const winner = batchLegs.find((l) => l.is_winner) ?? null;
  const batchOpen = batchLegs.some((l) => LEG_OPEN.has(l.status));
  const resultSavedNow = Boolean(saveState?.ok && result);
  const sessionEnded = session?.phase === 'ended';
  // Start the next calls when this round is over: nobody picked up, or the result of the conversation was saved.
  const parNextKey = !par || par.paused || par.finished || live ? '' :
    session && sessionEnded && winner ? (resultSavedNow || (session.talked === 0 && !result && !notes.trim()) ? `call-${session.key}` : '') :
    !session && batchLegs.length > 0 && !batchOpen ? `batch-${batchNo}` : '';
  useEffect(() => {
    if (!parNextKey || !parId || parAdvanced.current === parNextKey) return undefined;
    const timer = window.setTimeout(() => {
      parAdvanced.current = parNextKey;
      if (session) { setDismissed(session.key); setSession(null); }
      void nextBatch(parId, (par?.legs ?? []).map((l) => l.lead_id).filter((v): v is string => Boolean(v)));
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [parNextKey, parId, nextBatch, par, session]);

  const startDialing = () => { if (lines > 1) void startParallel(); else void startPower(); };

  const pick = (l: Lead) => {
    setLead(l);
    setNumber(l.phone ?? '');
    setDialError(null);
  };

  // The call is registered a moment after it starts; try a few times.
  const recordId = async (): Promise<string | null> => {
    // A call the server connected to you is saved on the picked-up line's own record.
    if (par && winner?.call_id) return winner.call_id;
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
      if (result === 'meeting_booked') setStats((v) => ({ ...v, meetings: v.meetings + 1 }));
    } catch {
      setSaveState({ ok: false, text: 'We could not save this yet. Check your connection and try again.' });
    } finally {
      setSaving(false);
    }
  };

  // The call timer ticks only while someone is on the line.
  const talking = session?.phase === 'active' || session?.phase === 'held';
  const inProgress = Boolean(session && session.phase !== 'ended');
  useEffect(() => {
    if (!inProgress) return undefined;
    queueMicrotask(() => setNow(Date.now()));
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [inProgress]);
  const waitingToConnect = session?.phase === 'dialing' || session?.phase === 'ringing';
  const rangFor = call && waitingToConnect ? formatDuration(Math.max(0, Math.floor(((now || call.startedAt) - call.startedAt) / 1000))) : '';

  const ended = session?.phase === 'ended';
  const refreshKey = `${session?.key ?? 0}-${ended ? 1 : 0}-${par?.dialed ?? 0}`;
  useEffect(() => { queueMicrotask(() => void loadNumbers()); }, [loadNumbers, refreshKey]);
  const closeCall = () => { if (session) setDismissed(session.key); setSession(null); };

  // One key for each action. Keys are ignored while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (typing(e.target)) { if (e.key === 'Escape') (e.target as HTMLElement).blur(); return; }
      if (keysBlocked() || e.key.toLowerCase() === 'g') return;
      const k = e.key.toLowerCase();
      if (talking) {
        if (k === 'm') { e.preventDefault(); toggleMute(); }
        else if (k === 'o') { e.preventDefault(); toggleHold(); }
        else if (k === 'k') { e.preventDefault(); setKeypad((v) => !v); }
        else if (k === ' ') { e.preventDefault(); hangup(); }
        else if (k === 'n') { e.preventDefault(); notesRef.current?.focus(); }
      } else if (session?.phase === 'dialing') {
        if (k === ' ') { e.preventDefault(); hangup(); }
      } else if (session?.phase === 'ringing') {
        if (k === 'enter') { e.preventDefault(); answer(); }
      } else if (ended) {
        const idx = Number(k) - 1;
        if (idx >= 0 && idx < RESULTS.length) { e.preventDefault(); setResult(RESULTS[idx].key); setSaveState(null); }
        else if (k === 'n') { e.preventDefault(); notesRef.current?.focus(); }
        else if (k === 'enter' && (result || notes.trim())) { e.preventDefault(); void save(); }
      } else if (!session && !power && !par && k === 'p') { e.preventDefault(); startDialing(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const cardName = session ? (par && winner ? (winner.lead_name ?? winner.phone) : (session.leadName ?? session.number)) : '';
  const headLine = !session ? '' :
    session.phase === 'ringing' ? 'Incoming call' :
    session.phase === 'dialing' ? 'Ringing…' :
    session.phase === 'held' ? 'On hold' :
    session.phase === 'active' ? (par && winner ? winner.phone : session.leadName ? session.number : 'Connected') :
    (session.outcome ?? 'Call ended');
  const timer = !session || !call ? '' :
    talking ? formatDuration(talkSeconds(call, now || call.answeredAt || call.startedAt)) :
    ended && session.talked > 0 ? formatDuration(session.talked) : '';
  const about = session?.known ? lead : (!session ? lead : null);
  const current = power && !power.finished ? power.queue[power.index] : null;
  // What happened before with this number: the last calls, newest first.
  const historyNumber = session?.number ?? (about ?? current)?.phone ?? null;
  const history = historyNumber
    ? (allCalls ?? []).filter((c) => (c.number ?? '').replace(/\D/g, '') === historyNumber.replace(/\D/g, '') && c.at < new Date(session?.key ?? Date.now()).toISOString()).slice(0, 5)
    : [];

  return (
    <div className="fit">
      <PageHeader
        title="Dialer"
        sub={par ? `${par.dialed} called, ${par.connects} ${par.connects === 1 ? 'conversation' : 'conversations'}` : power ? (power.finished ? 'List finished' : `${Math.min(power.index + 1, power.queue.length)} of ${power.queue.length} in this list`) : 'Call one person, or call your list one after another.'}
      >
        {par ? (
          <>
            {!par.finished && <button type="button" className={`btn ${session ? '' : 'btn-primary'}`} onClick={() => pauseParallel(!par.paused)}>{par.paused ? <><Play size={15} aria-hidden="true" />Resume</> : <><Pause size={15} aria-hidden="true" />{live ? 'Pause after this call' : 'Pause'}</>}</button>}
            <button type="button" className="btn" onClick={stopParallel}>{par.finished ? 'Close' : 'Stop'}</button>
          </>
        ) : !power ? (
          <>
            <label htmlFor="power-lines" className="sr-only">How many people to call at once</label>
            <select id="power-lines" value={lines} onChange={(e) => setLines(Number(e.target.value))} className="field">
              <option value={1}>1 line</option>
              {[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} lines at once</option>)}
            </select>
            <label htmlFor="power-list" className="sr-only">Leads to call</label>
            <select id="power-list" value={powerList} disabled={lines > 1} title={lines > 1 ? 'Several lines call your queue in priority order' : undefined} onChange={(e) => { setPowerList(e.target.value); setPowerError(null); }} className="field">
              {POWER_LISTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <button type="button" className="btn btn-primary" onClick={startDialing} disabled={powerLoading || live || state.line !== 'ready'}>
              <Phone size={15} aria-hidden="true" />{powerLoading ? 'Loading leads…' : 'Start dialing'}<kbd>P</kbd>
            </button>
          </>
        ) : (
          <>
            {!power.finished && (power.paused
              ? (power.retry
                  ? <button type="button" className="btn" onClick={retryLead} disabled={live}>Try this lead again</button>
                  : <button type="button" className="btn btn-primary" onClick={nextLead} disabled={live}><Play size={15} aria-hidden="true" />Resume</button>)
              : <button type="button" className={`btn ${session ? '' : 'btn-primary'}`} onClick={() => { setCountdown(null); setPower({ ...power, paused: true }); }}><Pause size={15} aria-hidden="true" />{live ? 'Pause after this call' : 'Pause'}</button>)}
            {!power.finished && <button type="button" className="btn" onClick={nextLead} disabled={live || (power.stage === 'dialing' && !power.paused)}><SkipForward size={15} aria-hidden="true" />Next lead</button>}
            <button type="button" className="btn" onClick={() => { setCountdown(null); setPower(null); }}>{power.finished ? 'Close list' : 'Stop'}</button>
          </>
        )}
      </PageHeader>

      <div className="dash dash-2 bleed">
        <section className="dash-main bleed-pad" style={{ gap: 16 }}>
          {(powerError || (power && (power.note || power.paused || readyForNext || power.finished))) && (
            <div role="status" className="rounded-lg bg-[var(--soft)] px-3 py-2 text-[13px]" style={{ color: powerError || power?.note ? 'var(--bad)' : 'var(--ink)' }}>
              {powerError ?? (power!.finished ? 'Every lead in this list was called.'
                : power!.note ? power!.note
                : power!.paused ? 'Paused. No new call starts until you resume.'
                : `Next call in ${countdown ?? GAP_SECONDS}…`)}
            </div>
          )}

          {par && (par.note || par.paused) && (
            <div role="status" className="rounded-lg bg-[var(--soft)] px-3 py-2 text-[13px]" style={{ color: par.note && !par.finished ? 'var(--bad)' : 'var(--ink)' }}>
              {par.note ?? 'Paused. No new calls start until you resume.'}
            </div>
          )}
          {par && (!session || waitingToConnect) ? (
            par.finished ? null : batchLegs.length > 0 ? (
              <>
                <RingingLines
                  incoming={false}
                  lanes={batchLegs.map((l) => ({ key: l.id, name: l.lead_name ?? l.phone, sub: l.lead_name ? l.phone : '', time: '', state: LEG_TEXT[l.status] ?? 'Calling', over: !LEG_OPEN.has(l.status) }))}
                />
                <div className="text-[13px] text-[var(--mute)]">The first person who picks up is connected to you. The other lines stop.</div>
              </>
            ) : <div className="text-[var(--mute)]">Starting the calls…</div>
          ) : session && waitingToConnect ? (
            <>
              <RingingLines
                incoming={session.phase === 'ringing'}
                lanes={[{ key: String(session.key), name: cardName, sub: session.leadName ? [lead?.title, lead?.company].filter(Boolean).join(', ') || session.number : '', time: rangFor }]}
              />
              <div className="flex flex-wrap items-center gap-2">
                {session.phase === 'ringing' ? (
                  <>
                    <button type="button" className="btn btn-lg btn-primary" onClick={answer}><Phone size={16} aria-hidden="true" />Accept<kbd>Enter</kbd></button>
                    <button type="button" className="btn btn-lg" onClick={decline}>Decline</button>
                  </>
                ) : (
                  <button type="button" className="btn btn-lg btn-end" onClick={hangup}><PhoneOff size={16} aria-hidden="true" />Cancel call<kbd>Space</kbd></button>
                )}
                <span className="text-[13px] text-[var(--mute)]">{session.phase === 'ringing' ? 'Someone is calling you.' : 'The call card opens the moment they pick up.'}</span>
              </div>
              {power && power.queue.length > power.index + 1 && (
                <div className="block-scroll">
                  <div className="block-head"><h2>Up next</h2><span className="text-[13px] text-[var(--mute)]">{power.queue.length - power.index - 1} left after this</span></div>
                  <div className="block-body">
                    {power.queue.slice(power.index + 1, power.index + 13).map((l) => (
                      <div key={l.id} className="lrow">
                        <div className="grow"><div className="t1">{l.name ?? l.phone}</div></div>
                        <div className="hidden flex-1 truncate text-[var(--mute)] sm:block">{[l.title, l.company].filter(Boolean).join(', ')}</div>
                        <div className="num text-[var(--mute)]">{l.name ? l.phone : ''}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : session ? (
            <div className={`callcard ${talking ? 'live' : ended && session.talked > 0 ? 'after' : ''}`}>
              <div className="callhead" aria-live="polite">
                <div className="min-w-0">
                  <h2 className="truncate">{cardName}</h2>
                  <p className={talking ? '' : 'text-[var(--mute)]'}>{headLine}</p>
                </div>
                {timer && <div className="t num">{timer}</div>}
                {ended && <button type="button" className="btn btn-icon btn-ghost" style={{ marginLeft: timer ? 0 : 'auto' }} aria-label="Close this call" title="Close" onClick={closeCall}><X size={17} aria-hidden="true" /></button>}
              </div>

              {session.phase === 'dialing' && (
                <div className="callctl items-center">
                  <div className="ringbar min-w-0 flex-1" aria-hidden="true"><u /></div>
                  <button type="button" className="btn btn-lg btn-end push" onClick={hangup}><PhoneOff size={16} aria-hidden="true" />Cancel call</button>
                </div>
              )}
              {session.phase === 'ringing' && (
                <div className="callctl">
                  <button type="button" className="btn btn-lg" onClick={decline}>Decline</button>
                  <button type="button" className="btn btn-lg btn-primary push" onClick={answer}><Phone size={16} aria-hidden="true" />Accept</button>
                </div>
              )}
              {talking && call && (
                <div className="callctl">
                  <button type="button" className="btn btn-lg" aria-pressed={call.muted} onClick={toggleMute}>{call.muted ? <MicOff size={16} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}{call.muted ? 'Unmute' : 'Mute'}<kbd>M</kbd></button>
                  <button type="button" className="btn btn-lg" aria-pressed={session.phase === 'held'} onClick={toggleHold}><Pause size={16} aria-hidden="true" />{session.phase === 'held' ? 'Resume' : 'Hold'}<kbd>O</kbd></button>
                  <button type="button" className="btn btn-lg" aria-pressed={keypad} onClick={() => setKeypad((v) => !v)}><Grid3x3 size={16} aria-hidden="true" />Keypad<kbd>K</kbd></button>
                  <button type="button" className="btn btn-lg btn-end push" onClick={hangup}><PhoneOff size={16} aria-hidden="true" />End call<kbd>Space</kbd></button>
                  {keypad && (
                    <div className="grid w-full max-w-[200px] grid-cols-3 gap-1.5">
                      {KEYS.map((k) => <button key={k} type="button" className="btn btn-lg num" onClick={() => sendDigit(k)}>{k}</button>)}
                    </div>
                  )}
                </div>
              )}

              <div className="cc-body grid flex-1 grid-cols-1 md:grid-cols-[1.15fr_1fr]">
                <div className="flex flex-col px-6 py-5">
                  <label htmlFor="dialer-notes" className="text-[13px] text-[var(--mute)]">Notes</label>
                  <textarea
                    id="dialer-notes"
                    ref={notesRef}
                    value={notes}
                    onChange={(e) => { setNotes(e.target.value.slice(0, 5000)); setSaveState(null); }}
                    placeholder="Press N and type"
                    className="mt-2 min-h-[170px] w-full flex-1 resize-none border-0 bg-transparent p-0 text-base leading-relaxed"
                    style={{ border: 0, boxShadow: 'none' }}
                  />
                  {!session.known && /^\+\d{7,15}$/.test(session.number) && (
                    <form onSubmit={saveLead} className="mt-3 border-t border-[var(--line)] pt-4">
                      <div className="text-[13px] font-semibold">This number is not in your leads</div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <label htmlFor="new-lead-name" className="sr-only">Name</label>
                        <input id="new-lead-name" value={newName} onChange={(e) => { setNewName(e.target.value); setLeadState(null); }} placeholder="Name" autoComplete="off" className="field min-w-0 flex-1 basis-32" />
                        <label htmlFor="new-lead-company" className="sr-only">Company (optional)</label>
                        <input id="new-lead-company" value={newCompany} onChange={(e) => setNewCompany(e.target.value)} placeholder="Company (optional)" autoComplete="off" className="field min-w-0 flex-1 basis-32" />
                        <button type="submit" className="btn" disabled={leadSaving || !newName.trim()}>{leadSaving ? 'Saving…' : 'Save as lead'}</button>
                      </div>
                      {leadState && !leadState.ok && <div role="alert" className="mt-2 text-[13px] text-[var(--bad)]">{leadState.text}</div>}
                    </form>
                  )}
                  {leadState?.ok && <div role="status" className="mt-2 text-[13px] text-[var(--ok)]">{leadState.text}</div>}
                </div>

                <div className="flex flex-col gap-3 border-t border-[var(--line)] px-6 py-5 md:border-l md:border-t-0">
                  <div className="text-[13px] text-[var(--mute)]">{ended ? 'What happened?' : 'You can pick the result when the call ends.'}</div>
                  <div className="og">
                    {RESULTS.map((r, i) => (
                      <button key={r.key} type="button" disabled={!ended} aria-pressed={result === r.key} onClick={() => { setResult(result === r.key ? null : r.key); setSaveState(null); }}>
                        {r.label}<kbd>{i + 1}</kbd>
                      </button>
                    ))}
                  </div>
                  {result === 'callback' && (
                    <div>
                      <label htmlFor="dialer-callback" className="text-[13px] font-semibold">Call back on</label>
                      <input id="dialer-callback" type="datetime-local" value={callbackAt} onChange={(e) => { setCallbackAt(e.target.value); setSaveState(null); }} className="field mt-1.5 w-full max-w-xs" />
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-3">
                    <button type="button" className="btn btn-lg btn-primary" onClick={() => void save()} disabled={saving || (!result && !notes.trim())}>
                      {saving ? 'Saving…' : result ? (power && !power.paused ? 'Save and call next' : 'Save') : 'Save notes'}{ended && <kbd>Enter</kbd>}
                    </button>
                    {saveState && <div role={saveState.ok ? 'status' : 'alert'} className="text-[13px]" style={{ color: saveState.ok ? 'var(--ok)' : 'var(--bad)' }}>{saveState.text}</div>}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
              <form onSubmit={startCall} className="flex flex-wrap items-start gap-2">
                <div className="min-w-0 flex-1 basis-52">
                  <label htmlFor="dialer-number" className="sr-only">Phone number</label>
                  <input
                    id="dialer-number" type="tel" inputMode="tel" value={number}
                    onChange={(e) => { setNumber(e.target.value); setDialError(null); }}
                    placeholder="Type a number, or pick a lead below"
                    className="field num w-full" style={{ minHeight: 44, fontSize: 16 }}
                  />
                </div>
                <button type="submit" className="btn btn-lg" disabled={busy || live || state.line !== 'ready' || !number.trim()}>
                  <Phone size={16} aria-hidden="true" />{busy ? 'Checking…' : 'Call'}
                </button>
                {dialError && <div role="alert" className="basis-full text-[13px] text-[var(--bad)]">{dialError}</div>}
                {state.line !== 'ready' && !dialError && <div className="basis-full text-[13px] text-[var(--mute)]">Your line is connecting. You can call in a moment.</div>}
              </form>

              <div className="block-scroll">
                <div className="block-head items-center">
                  <h2>{power ? 'Up next' : 'Your leads'}</h2>
                  {!power && <SearchField id="dialer-search" label="Search leads" value={search} onChange={setSearch} placeholder="Search name, company or number" />}
                </div>
                <div className="block-body">
                {power ? (
                  power.queue.slice(power.index + (power.stage === 'on_call' || power.paused ? 1 : 0), power.index + 9).map((l) => (
                    <div key={l.id} className="hrow">
                      <span className="min-w-0 flex-1 basis-40 truncate font-semibold">{l.name ?? 'No name'}</span>
                      <span className="hidden min-w-0 flex-1 basis-40 truncate text-[var(--mute)] sm:block">{[l.title, l.company].filter(Boolean).join(', ')}</span>
                      <span className="num text-[var(--mute)]">{l.phone}</span>
                    </div>
                  ))
                ) : leadsFailed && !leads ? (
                  <div role="alert" className="flex flex-wrap items-center gap-3 border-t border-[var(--line)] py-4 text-sm">
                    <span className="flex-1">We could not load your leads.</span>
                    <button type="button" className="btn" onClick={() => void loadLeads()}>Try again</button>
                  </div>
                ) : !leads ? <SkeletonRows cols={3} /> : leads.length === 0 ? (
                  q ? <NextStep text="No lead matches your search." />
                    : <NextStep text="No leads yet. Import a list, or type a number above."><Link href="/v2/leads/import" className="btn no-underline">Import leads</Link></NextStep>
                ) : (
                  leads.map((l) => {
                    const chosen = lead?.id === l.id && number === l.phone;
                    return (
                      <button key={l.id} type="button" onClick={() => pick(l)} aria-pressed={chosen} className="hrow" style={chosen ? { background: 'var(--soft)' } : undefined}>
                        <span className="min-w-0 flex-1 basis-40 truncate pl-2 font-semibold">{l.name ?? 'No name'}</span>
                        <span className="hidden min-w-0 flex-1 basis-40 truncate text-[var(--mute)] sm:block">{[l.title, l.company].filter(Boolean).join(', ')}</span>
                        <span className="num pr-2 text-[var(--mute)]">{l.phone}</span>
                      </button>
                    );
                  })
                )}
                </div>
              </div>
            </>
          )}
        </section>

        <aside className="dash-side">
          <div>
            <h2 className="m-0 mb-1 text-sm font-semibold" style={{ fontFamily: 'inherit' }}>This session</h2>
            <dl className="kv">
              <div><dt>Dials</dt><dd className="num">{stats.dials + (par?.dialed ?? 0)}</dd></div>
              <div><dt>People reached</dt><dd className="num">{par ? Math.max(stats.reached, par.connects) : stats.reached}</dd></div>
              <div><dt>Meetings booked</dt><dd className="num">{stats.meetings}</dd></div>
            </dl>
          </div>
          {(about ?? current) && (() => {
            const p = (about ?? current)!;
            return (
              <div>
                <h2 className="m-0 mb-1 text-sm font-semibold" style={{ fontFamily: 'inherit' }}>About {p.name?.split(' ')[0] ?? 'this lead'}</h2>
                <dl className="kv">
                  {p.title && <div><dt>Role</dt><dd>{p.title}</dd></div>}
                  {p.company && <div><dt>Company</dt><dd>{p.company}</dd></div>}
                  {p.phone && <div><dt>Phone</dt><dd className="num">{p.phone}</dd></div>}
                  {session && session.direction === 'outgoing' && callerId && !par && <div><dt>Calling from</dt><dd className="num">{callerId}</dd></div>}
                  <div><dt>Status</dt><dd><Badge>{p.status === 'queued' ? 'new' : p.status.replace(/_/g, ' ')}</Badge></dd></div>
                </dl>
              </div>
            );
          })()}
          {myNumbers && (
            <div>
              <h2 className="m-0 mb-1 text-sm font-semibold" style={{ fontFamily: 'inherit' }}>Your numbers today</h2>
              {myNumbers.length === 0 ? (
                <NextStep text="You need a phone number to call."><Link href="/v2/numbers" className="btn no-underline">Get a number</Link></NextStep>
              ) : (
                <>
                  {myNumbers.map((n) => {
                    const full = n.today >= n.cap;
                    return (
                      <div key={n.id} className="use">
                        <div><span className="num">{n.phone}</span><span className="num text-[var(--mute)]">{full ? 'Resting' : `${n.today} of ${n.cap}`}</span></div>
                        <i><u style={{ width: `${Math.min(100, Math.round((n.today / Math.max(1, n.cap)) * 100))}%`, background: full ? 'var(--wait)' : undefined }} /></i>
                      </div>
                    );
                  })}
                  <p className="m-0 mt-1 text-[13px] text-[var(--mute)]">
                    A number rests for the day at {myNumbers[0].cap} calls, so it keeps getting answered.{myNumbers.length > 1 ? ' Calls move to your next number by themselves.' : ''}
                  </p>
                </>
              )}
            </div>
          )}
          {history.length > 0 && (
            <div>
              <h2 className="m-0 mb-1 text-sm font-semibold" style={{ fontFamily: 'inherit' }}>Earlier calls</h2>
              {history.map((c) => (
                <div key={c.id} className="lrow" style={{ minHeight: 40 }}>
                  <div className="grow"><div className="t2" style={{ color: 'var(--ink)' }}>{RESULT_STYLE[c.result].label}{c.result === 'connected' ? `, ${formatDuration(c.seconds)}` : ''}</div></div>
                  <div className="num text-[13px] text-[var(--mute)]">{dayTime(c.at)}</div>
                </div>
              ))}
            </div>
          )}
          <button type="button" className="link mt-auto w-fit" onClick={openKeys}>Keyboard shortcuts <kbd>?</kbd></button>
        </aside>
      </div>
    </div>
  );
}
