'use client';

import { track } from '@/lib/analytics/client';
import { safeSlug } from '@/lib/analytics/privacy';
import { useSaved } from '@/components/v2/saved';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown, Ban, CalendarCheck, CalendarClock, Columns3, Grip, ListFilter, Lock, MapPin, MessageSquare, Mic, MicOff, Pause, Pencil, Phone, PhoneCall,
  PhoneOff, Play, ShieldCheck, SkipForward, Square, ThumbsUp, UserRoundX, Voicemail, X, type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { getCountryCallingCode, type CountryCode } from 'libphonenumber-js';
import { Avatar, PageHeader, SearchField, Tabs, ago } from '@/components/v2/ui';
import { Menu, MenuCheck, MenuCheckMark, Pop, Select } from '@/components/v2/controls';
import { Flag, PhoneNumber } from '@/components/v2/phone-number';
import { LeadTimeline } from '@/components/v2/timeline';
import { Pic } from '@/components/v2/pic';
import { splitNotes } from '@/lib/v2/timeline';
import { LeadDrawer, Result, StatusTag, callsWith, listName, resultOf, sendLead } from '@/components/v2/lead';
import { QueueTable, COLUMNS, type ColumnId, type QueueData, type QueueLead, useWide } from '@/components/v2/queue-table';
import { LiveList, RingingStage, type ListLine, type SessionCall, type StageLane } from '@/components/v2/dialing-stage';
import { AnswerList, AnswerNow, useAnswers } from '@/components/v2/answers';
import { lastObjection } from '@/lib/v2/objections';
import { ScriptCard } from '@/components/v2/script-card';
import { WordList, useLiveWords } from '@/components/v2/live-words';
import { machineHeard } from '@/lib/v2/greeting';
import { comesBack, leaveOut, neverPlaced } from '@/lib/v2/round';
import { readLeft, writeLeft, type LeftList } from '@/lib/v2/left-list';
import { inSeconds, type PickupTime } from '@/lib/v2/pickup-time';
import { createClient } from '@/lib/supabase/client';
import { Keypad } from '@/components/v2/call-bar';
import { useCalls } from '@/components/v2/use-calls';
import { keysBlocked, useFocusMode, useNav } from '@/components/v2/nav-context';
import { allows, plansWith } from '@/lib/v2/plan';
import { LineBars, SoundPanel } from '@/components/v2/sound-panel';
import { usePhone } from '@/components/v2/phone';
import { endText, talkSeconds } from '@/lib/v2/engine/machine';
import { formatDuration } from '@/lib/v2/call-view';
import { countryName, phoneInfo, timeThere } from '@/lib/v2/phone-info';
import { midnightOf, workDay } from '@/lib/v2/work-day';
import { pickedTime } from '@/lib/v2/when';
import { WhenField, meetingSaved } from '@/components/v2/when-field';

type Lead = Pick<QueueLead, 'id' | 'name' | 'company' | 'title' | 'phone' | 'status' | 'notes' | 'email'>;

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
interface Leg { id: string; lead_id: string | null; lead_name: string | null; phone: string; status: string; is_winner: boolean; batch_number: number; call_id: string | null; hangup_cause?: string | null; telnyx_call_id?: string | null }
type LineCount = '1' | '2' | '3' | '4' | '5';
interface Parallel {
  id: string; status: string; dialed: number; connects: number; legs: Leg[];
  paused: boolean; finished: boolean; note: string | null;
  /** The leads that were ticked, when the session calls only those. */
  list?: Lead[];
  /** Names your own line, which stays open for the whole session. */
  key: string;
}
const LEG_OPEN = new Set(['dialing', 'ringing', 'answered', 'connected']);
const LEG_TEXT: Record<string, string> = {
  dialing: 'Calling', ringing: 'Ringing', answered: 'Picked up', connected: 'Connected', no_answer: 'No answer',
  busy: 'Busy', failed: 'Did not connect', canceled: 'Stopped', voicemail: 'Voicemail',
};
const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

const RESULTS: Array<{ key: string; label: string; icon: LucideIcon }> = [
  { key: 'interested', label: 'Interested', icon: ThumbsUp },
  { key: 'meeting_booked', label: 'Meeting booked', icon: CalendarCheck },
  { key: 'callback', label: 'Call back', icon: CalendarClock },
  { key: 'voicemail', label: 'Left voicemail', icon: Voicemail },
  { key: 'gatekeeper', label: 'Gatekeeper', icon: ShieldCheck },
  { key: 'not_interested', label: 'Not interested', icon: X },
  { key: 'wrong_number', label: 'Wrong number', icon: UserRoundX },
  { key: 'dnc', label: 'Do not call', icon: Ban },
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
  /** People left out because they cannot be called now: do not call, or outside calling hours. */
  skipped: number;
}
/** Countries offered in the number box. Any other works too: start the number with + and its country code. */
const DIAL_COUNTRIES: CountryCode[] = ['US', 'CA', 'GB', 'AU', 'IE', 'NZ', 'DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'CH', 'AT', 'SE', 'NO', 'DK', 'FI', 'PL', 'PT', 'AE', 'SA', 'IN', 'PK', 'SG', 'ZA', 'MX', 'BR'];
const SORTS = [{ value: 'best', label: 'Best to call' }, { value: 'company', label: 'Group by company' }, { value: 'newest', label: 'Newest first' }, { value: 'oldest', label: 'Oldest first' }, { value: 'name_az', label: 'Name A to Z' }];
type TabId = 'all' | 'callbacks' | 'new' | 'tried';
const GAP_SECONDS = 4;
/** Between two people who cannot be called, so a long run of them is not taken for misuse. */
const SKIP_MS = 1000;
/** A phone that rings longer than this has no voicemail: the list goes on. */
const RING_MS = 45_000;
const LEFT_LIST = 'gd_v2_left_list';

const sameNumber = (a: string | null | undefined, b: string) => { const x = (a ?? '').replace(/\D/g, ''), y = b.replace(/\D/g, ''); return x.length >= 10 && (x === y || x === `1${y}`); };

/** The lead that already has this number, if any. Gives up after two seconds so a call is never held back. */
async function leadWithNumber(digits: string): Promise<Lead | null> {
  if (digits.length < 10) return null;
  try {
    const res = await fetch(`/api/v2/leads?page=0&q=${digits.slice(-10)}`, { credentials: 'same-origin', signal: AbortSignal.timeout(2000) });
    const data = res.ok ? ((await res.json()) as { leads?: Lead[] }) : null;
    return data?.leads?.find((l) => sameNumber(l.phone, digits)) ?? null;
  } catch {
    return null;
  }
}

export default function DialerPage() {
  const { state, dial, findCallRecord, answer, decline, hangup, toggleMute, toggleHold, sendDigit, setAutoAnswer, callerId, quality, openLine, closeLine, openLineState, syncLine, skipVoicemail } = usePhone();
  const call = state.call;
  const { calls: allCalls } = useCalls(14);

  const [number, setNumber] = useState('');
  const [lead, setLead] = useState<Lead | null>(null);
  const [dialError, setDialError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [oneOpen, setOneOpen] = useState(false);

  // The queue: who to call now, and the filters that shape it.
  const [tab, setTab] = useState<TabId>('all');
  const [sort, setSort] = useSaved<string>('gd_v2_dialer_order', 'best', SORTS.map((x) => x.value));
  const [area, setArea] = useState('');
  const [named, setNamed] = useState(false);
  const [who, setWho] = useState('');
  const [rowSize, setRowSize] = useSaved<'normal' | 'compact'>('gd_v2_dialer_rows', 'normal', ['normal', 'compact']);
  const [list, setList] = useState('');
  /** Leads ticked on the Leads page, to call only those. */
  const [only, setOnly] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [queue, setQueue] = useState<QueueData | null>(null);
  const [queueFailed, setQueueFailed] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [cursor, setCursor] = useState(0);
  const [openLead, setOpenLead] = useState<Lead | null>(null);
  const [hidden, setHidden] = useState<Set<ColumnId>>(new Set());
  const [log, setLog] = useState<SessionCall[]>([]);

  const [session, setSession] = useState<Session | null>(null);
  const [notes, setNotes] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [callbackAt, setCallbackAt] = useState('');
  const [meetingAt, setMeetingAt] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveState, setSaveState] = useState<{ ok: boolean; text: string } | null>(null);
  const [newName, setNewName] = useState('');
  const [newCompany, setNewCompany] = useState('');
  const [leadSaving, setLeadSaving] = useState(false);
  const [leadState, setLeadState] = useState<{ ok: boolean; text: string } | null>(null);

  const [power, setPower] = useState<Power | null>(null);
  const [powerLoading, setPowerLoading] = useState(false);
  const [powerError, setPowerError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  // Your numbers and how much of today's limit each has used. Read again whenever a call ends.
  const [myNumbers, setMyNumbers] = useState<Array<{ id: string; phone: string; today: number; cap: number; main: boolean }> | null>(null);
  const [trialFrom, setTrialFrom] = useState<string | null>(null);
  const loadNumbers = useCallback(async () => {
    try {
      const res = await fetch('/api/numbers/list', { credentials: 'same-origin' });
      if (!res.ok) return;
      const json = (await res.json()) as { numbers?: Array<{ id: string; phone_number: string; is_default?: boolean; status?: string; stats?: { calls_today?: number; daily_cap?: number } }> };
      const mine = (json.numbers ?? []).filter((n) => !n.status || n.status === 'active').map((n) => ({
        id: n.id, phone: n.phone_number, today: n.stats?.calls_today ?? 0, cap: n.stats?.daily_cap ?? 100, main: Boolean(n.is_default),
      }));
      // On the free trial calls go out from the shared GrowthDialer number.
      const from = mine.length ? null : await fetch('/api/v2/plan', { credentials: 'same-origin', cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { callsFrom?: string | null } | null;
      setMyNumbers(mine);
      setTrialFrom(from?.callsFrom ?? null);
    } catch { /* the block stays as it was */ }
  }, []);
  // Calling several people at once: the server places the calls and connects the first person who picks up.
  // The way of dialing stays as it was chosen, also after a reload. The plan has the last word.
  const [savedLines, setSavedLines] = useSaved<LineCount>('gd_v2_lines', '1', ['1', '2', '3', '4', '5']);
  const { limits } = useNav();
  const lines = allows(limits, 'parallel') ? Math.min(Number(savedLines), limits.lines) : 1;
  const setLines = useCallback((n: number) => setSavedLines(String(n) as LineCount), [setSavedLines]);
  const [modeOpen, setModeOpen] = useState(false);
  // How fast people who picked up were on your line. Read when the way of calling is opened.
  const [pickup, setPickup] = useState<PickupTime | null>(null);
  useEffect(() => {
    if (!modeOpen || lines === 1) return undefined;
    let alive = true;
    void fetch('/api/v2/pickup-time', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null))
      .then((j: { time?: PickupTime | null } | null) => { if (alive) setPickup(j?.time ?? null); }).catch(() => undefined);
    return () => { alive = false; };
  }, [modeOpen, lines]);
  const [par, setPar] = useState<Parallel | null>(null);
  const parBusy = useRef(false);
  const parAdvanced = useRef<string>('');
  const [dismissed, setDismissed] = useState<number | null>(null);
  const [keypad, setKeypad] = useState(false);
  const [side, setSide] = useState<'lead' | 'script' | 'words'>('lead');
  const [now, setNow] = useState(0);
  const notesRef = useRef<HTMLTextAreaElement>(null);
  // Your recorded voicemail message, and the call it is being left on.
  const [message, setMessage] = useState<{ seconds: number } | null>(null);
  // Leaving it without a key press happens only after the user turned it on.
  const [leaveSelf, setLeaveSelf] = useSaved<'on' | 'off'>('gd_v2_leave_message', 'off', ['on', 'off']);
  const [leaving, setLeaving] = useState<{ key: number; until: number | null } | null>(null);
  const leftSaved = useRef<number | null>(null);
  useEffect(() => {
    let alive = true;
    void fetch('/api/v2/voicemail-message', { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null))
      .then((j: { message?: { seconds: number } | null } | null) => { if (alive) setMessage(j?.message ?? null); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  // Follow the engine's call. A new call starts a fresh wrap-up; the same call updates it.
  if (call && call.startedAt !== session?.key && call.startedAt !== dismissed) {
    setSession({
      key: call.startedAt, number: call.number, direction: call.direction,
      leadName: call.direction === 'outgoing' && lead && lead.phone === number ? lead.name : call.name,
      known: Boolean(call.direction === 'outgoing' && lead && lead.phone === number),
      phase: call.phase, outcome: null, talked: 0, reached: call.phase === 'active',
    });
    setKeypad(false);
    setNotes('');
    setResult(null);
    setCallbackAt('');
    setMeetingAt('');
    setSaveState(null);
    setNewName('');
    setNewCompany('');
    setLeadState(null);
  } else if (call && session && call.phase === 'ended' && session.phase !== 'ended' && (call.endReason === 'voicemail' || call.endReason === 'gone') && !result && !notes.trim()) {
    // Nobody to write anything about: the round goes on by itself.
    setDismissed(session.key);
    setSession(null);
  } else if (call && session && call.phase !== session.phase) {
    if (call.phase === 'ended') {
      const spoke = talkSeconds(call, call.endedAt ?? call.startedAt) > 0;
      setLog((l) => [{ key: String(session.key), name: session.leadName, phone: session.number, result: spoke ? 'connected' : session.direction === 'incoming' ? 'missed' : 'no_answer', at: session.key }, ...l.filter((c) => c.key !== String(session.key))].slice(0, 50));
    }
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

  const filterQuery = `tab=${tab}&sort=${sort}&q=${encodeURIComponent(q)}&area=${area}&named=${named ? 1 : 0}&who=${who}&list=${encodeURIComponent(list)}${only.length ? `&ids=${only.join(',')}` : ''}`;
  const fetchQueue = useCallback(async (): Promise<QueueData | null> => {
    try {
      const res = await fetch(`/api/v2/queue?${filterQuery}`, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      return (await res.json()) as QueueData;
    } catch {
      return null;
    }
  }, [filterQuery]);
  // Only the newest question counts: a slow answer for the filters before must not come back over it.
  const askedQueue = useRef(0);
  const loadQueue = useCallback(async () => {
    askedQueue.current += 1;
    const mine = askedQueue.current;
    const data = await fetchQueue();
    if (mine !== askedQueue.current) return;
    if (data) { setQueue(data); setQueueFailed(false); } else setQueueFailed(true);
  }, [fetchQueue]);
  useEffect(() => { queueMicrotask(() => { setPicked(new Set()); setCursor(0); }); }, [filterQuery]);
  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = JSON.parse(localStorage.getItem('gd_v2_queue_hidden') ?? '[]') as ColumnId[];
        if (Array.isArray(saved)) setHidden(new Set(saved.filter((c) => COLUMNS.some((x) => x.id === c))));
      } catch { /* every column shows */ }
    });
  }, []);
  const toggleColumn = (id: ColumnId) => setHidden((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    try { localStorage.setItem('gd_v2_queue_hidden', JSON.stringify([...next])); } catch { /* kept for this visit */ }
    return next;
  });
  /** The leads on screen in the order they are listed, for the keyboard. */
  const rows = useMemo(() => (queue ? [...queue.groups.due.leads, ...queue.groups.ready.leads] : []), [queue]);

  // Opened from a lead's Call button: fill in that lead. The call still starts with the Call button.
  useEffect(() => {
    // Opened from Inbox "Call back": the number is handed over once, not put in the address.
    try {
      const chosen = (sessionStorage.getItem('gd_v2_call_ids') ?? '').split(',').filter((x) => /^[0-9a-f-]{36}$/i.test(x));
      if (chosen.length) { sessionStorage.removeItem('gd_v2_call_ids'); queueMicrotask(() => setOnly(chosen)); }
      const handed = sessionStorage.getItem('gd_v2_dial_number');
      if (handed) {
        sessionStorage.removeItem('gd_v2_dial_number');
        if (/^\+?\d{7,15}$/.test(handed)) queueMicrotask(() => { setNumber(handed); setOneOpen(true); });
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
        setOneOpen(true);
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  const live = Boolean(call && call.phase !== 'ended');

  // A typed number may already belong to a lead: show their name, and keep the call on them.
  const typedDigits = number.replace(/\D/g, '');
  useEffect(() => {
    if (!oneOpen || lead || typedDigits.length < 10) return undefined;
    let alive = true;
    const timer = window.setTimeout(() => { void leadWithNumber(typedDigits).then((found) => { if (alive && found) setLead(found); }); }, 250);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [oneOpen, lead, typedDigits]);

  const callNow = async (to: string, known: Lead | null) => {
    if (!to || busy || live) return;
    setBusy(true);
    setDialError(null);
    const who = known ?? await leadWithNumber(to.replace(/\D/g, ''));
    setLead(who);
    setNumber(to);
    const outcome = await dial(to, who?.id ?? null);
    if (outcome.ok) setOneOpen(false);
    else if (oneOpen) setDialError(outcome.error);
    else toast.error(outcome.error);
    setBusy(false);
  };
  const startCall = (e: React.FormEvent) => {
    e.preventDefault();
    const to = number.replace(/[^\d+]/g, '');
    void callNow(to, sameNumber(lead?.phone, to) ? lead : null);
  };
  const callLead = (l: Lead) => { if (l.phone) void callNow(l.phone, l); };

  // ── Power dialing ──────────────────────────────────────────────
  /** Goes up whenever the list is paused, stopped or moved on, so an older run of it places no more calls. */
  const powerRun = useRef(0);
  useEffect(() => () => { powerRun.current += 1; }, []);
  const dialAt = useCallback(async (queue: Lead[], from: number, fromKey: number | null) => {
    powerRun.current += 1;
    const run = powerRun.current;
    for (let index = from; ; index += 1) {
      const target = queue[index];
      if (!target) {
        setPower((p) => (p ? { ...p, index: queue.length, stage: 'dialing', paused: true, finished: true, note: null } : p));
        return;
      }
      if (!target.phone) { setPower((p) => (p ? { ...p, skipped: p.skipped + 1 } : p)); continue; }
      setPower((p) => (p ? { ...p, index, stage: 'dialing', fromKey, note: null, retry: false, finished: false } : p));
      setLead(target);
      setNumber(target.phone);
      setDialError(null);
      const outcome = await dial(target.phone, target.id, () => powerRun.current === run);
      // Paused, stopped or moved on while it was being checked: nobody was called.
      if (!outcome.ok && powerRun.current !== run) return;
      if (!outcome.ok && outcome.skip) {
        // Only this person cannot be called. The list goes on, unless it was paused or stopped meanwhile.
        setPower((p) => (p ? { ...p, skipped: p.skipped + 1 } : p));
        await new Promise((r) => window.setTimeout(r, SKIP_MS));
        if (powerRun.current !== run) return;
        continue;
      }
      setPower((p) => {
        if (!p || p.index !== index) return p;
        return outcome.ok ? { ...p, stage: 'on_call' } : { ...p, paused: true, retry: true, note: `This lead was not called: ${outcome.error}` };
      });
      return;
    }
  }, [dial]);

  // A list left in the middle can be gone on with after a reload, or after a look at another page.
  const [left, setLeft] = useState<LeftList<Lead> | null>(null);
  const [userId, setUserId] = useState('');
  useEffect(() => {
    let alive = true;
    void createClient().auth.getSession().then(({ data }) => {
      if (!alive) return;
      const id = data.session?.user.id ?? '';
      try { setLeft(readLeft<Lead>(sessionStorage.getItem(LEFT_LIST), id, Date.now())); } catch { /* nothing kept */ }
      setUserId(id);
    }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  const forgetLeft = useCallback(() => { setLeft(null); try { sessionStorage.removeItem(LEFT_LIST); } catch { /* nothing kept */ } }, []);
  useEffect(() => {
    if (!power || !userId) return;
    const next = power.finished ? power.queue.length : power.stage === 'on_call' ? power.index + 1 : power.index;
    try {
      if (next >= power.queue.length) sessionStorage.removeItem(LEFT_LIST);
      else sessionStorage.setItem(LEFT_LIST, writeLeft({ queue: power.queue, next }, userId, Date.now()));
    } catch { /* it is just not kept */ }
  }, [power, userId]);
  const stopPower = () => { powerRun.current += 1; setCountdown(null); setPower(null); forgetLeft(); };
  const goOnWithLeft = () => {
    if (!left || live) return;
    const fromKey = session?.key ?? null;
    track('dial_session_started', { mode: 'power', lines: 1 });
    setLeft(null);
    setPower({ queue: left.queue, index: left.next, stage: 'dialing', fromKey, paused: false, note: null, retry: false, quick: 0, finished: false, skipped: 0 });
    void dialAt(left.queue, left.next, fromKey);
  };

  const startPower = async () => {
    if (powerLoading || live) return;
    setPowerLoading(true);
    setPowerError(null);
    try {
      let queue: Lead[];
      if (picked.size > 0) queue = rows.filter((l) => picked.has(l.id));
      else {
        const fresh = await fetchQueue();
        if (!fresh) throw new Error('queue');
        queue = [...fresh.groups.due.leads, ...fresh.groups.ready.leads];
      }
      if (queue.length === 0) {
        setPowerError('There is nobody to call right now with these filters. Change them, or import leads.');
        return;
      }
      setPicked(new Set());
      const fromKey = session?.key ?? null;
      track('dial_session_started', { mode: 'power', lines: 1 });
      setPower({ queue, index: 0, stage: 'dialing', fromKey, paused: false, note: null, retry: false, quick: 0, finished: false, skipped: 0 });
      setLeft(null);
      void dialAt(queue, 0, fromKey);
    } catch {
      setPowerError('We could not load your leads. Check your connection and try again.');
    } finally {
      setPowerLoading(false);
    }
  };

  const goTo = (index: number) => {
    if (!power || live) return;
    setCountdown(null);
    setPower({ ...power, paused: false, quick: 0 });
    void dialAt(power.queue, index, session?.key ?? null);
  };
  const nextLead = () => { if (power) goTo(power.index + 1); };
  /** After a pause: on with the next one, or with the one whose call had not gone out yet. */
  const resumeList = () => { if (power) goTo(power.stage === 'on_call' ? power.index + 1 : power.index); };
  const retryLead = () => {
    if (!power || live) return;
    setPower({ ...power, paused: false, quick: 0 });
    void dialAt(power.queue, power.index, session?.key ?? null);
  };

  const powerCall = Boolean(power && power.stage === 'on_call' && session && session.key !== power.fromKey && session.direction === 'outgoing');
  const powerEnded = powerCall && session?.phase === 'ended';
  const resultSaved = Boolean(saveState?.ok && result);
  const untouched = !result && !notes.trim();
  const voicemailEnd = log.some((c) => c.key === String(session?.key) && c.result === 'got_voicemail');
  // Move on by itself: nobody picked up and nothing is being written, or the result was saved.
  const readyForNext = Boolean(power && !power.paused && powerEnded && !live && (resultSaved || (((session?.talked ?? 0) === 0 || voicemailEnd) && untouched)));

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

  // Nobody answers and no voicemail either: the list does not wait forever.
  const ringsSince = power && call?.direction === 'outgoing' && call.phase === 'dialing' ? call.startedAt : null;
  useEffect(() => {
    if (ringsSince === null) return undefined;
    const timer = window.setTimeout(hangup, Math.max(0, ringsSince + RING_MS - Date.now()));
    return () => window.clearTimeout(timer);
  }, [ringsSince, hangup]);

  // ── Calling several lines at once ──────────────────────────────
  const parCall = async (path: string, body?: unknown) => {
    const res = await fetch(`/api/dialer/parallel-session/${path}`, {
      method: body === undefined && !path.includes('/') ? 'GET' : 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as { session?: { id: string; status: string; total_dialed?: number; total_connects?: number }; legs?: Leg[]; leads_dialed?: number; line?: boolean; error?: string; code?: string };
    return { ok: res.ok, status: res.status, json };
  };
  const applyPar = useCallback((json: { session?: { id: string; status: string; total_dialed?: number; total_connects?: number }; legs?: Leg[] }) => {
    if (!json.session) return;
    const sess = json.session;
    // An answer that arrives after Stop must not bring the stopped session back.
    const legs = (json.legs ?? []).map((l) => (l.lead_name && /^unknown\b/i.test(l.lead_name) ? { ...l, lead_name: null } : l));
    // Whoever the server has put on your line. The news comes at once by itself; this is for when it got lost.
    const on = legs.find((l) => l.is_winner && (l.status === 'answered' || l.status === 'connected') && !l.hangup_cause);
    syncLine(sess.id, on && sess.status === 'connected' ? { id: on.id, phone: on.phone, name: on.lead_name, call: on.call_id } : null);
    setPar((p) => (!p || p.id !== sess.id ? p : {
      list: p.list, key: p.key,
      id: sess.id, status: sess.status, dialed: sess.total_dialed ?? p?.dialed ?? 0, connects: sess.total_connects ?? p?.connects ?? 0,
      legs: legs.length ? legs : p?.legs ?? [], paused: p?.paused ?? false, finished: p?.finished ?? false, note: p?.note ?? null,
    }));
  }, [syncLine]);
  const startParallel = async () => {
    if (powerLoading || live) return;
    setPowerLoading(true); setPowerError(null);
    const key = crypto.randomUUID();
    const giveUp = () => { setAutoAnswer(false); closeLine(); };
    try {
      setAutoAnswer(true);
      if (session) { setDismissed(session.key); setSession(null); }
      // Always the people on screen, in the order on screen: what you see is who gets called.
      let list: Lead[];
      if (picked.size > 0) list = rows.filter((l) => picked.has(l.id));
      else {
        const fresh = await fetchQueue();
        if (!fresh) throw new Error('queue');
        list = [...fresh.groups.due.leads, ...fresh.groups.ready.leads];
      }
      list = list.slice(0, 500);
      const onlyIds = list.map((l) => l.id);
      if (onlyIds.length === 0) { giveUp(); setPowerError('There is nobody to call right now with these filters. Change them, or import leads.'); return; }
      openLine(key);
      const r = await parCall('start', { line_key: key, lines_count: lines, amd_enabled: true, vm_drop_enabled: leaveSelf === 'on' && Boolean(message), queue_config: { tab: 'queue', sort: 'priority', onlyIds } });
      if (!r.ok || !r.json.session) {
        giveUp();
        setPowerError(r.status === 429 && r.json.error ? r.json.error : r.status === 403 && (r.json.code === 'PLAN' || r.json.code === 'BILLING_BLOCKED') && r.json.error ? r.json.error : r.status === 402 || r.status === 403 ? 'Your plan does not allow calling several lines right now.' : 'We could not start calling. Try again in a moment.');
        return;
      }
      track('dial_session_started', { mode: 'parallel', lines });
      parAdvanced.current = '';
      setPicked(new Set());
      if (r.json.line === false) closeLine();
      syncLine(r.json.session.id, null);
      setPar({ list, key, id: r.json.session.id, status: r.json.session.status, dialed: r.json.session.total_dialed ?? 0, connects: 0, legs: r.json.legs ?? [], paused: false, finished: (r.json.legs ?? []).length === 0, note: (r.json.legs ?? []).length === 0 ? (onlyIds ? 'None of the people you picked can be called right now.' : 'There is nobody to call in your queue.') : null });
    } catch {
      giveUp();
      setPowerError('We could not start calling. Check your connection and try again.');
    } finally {
      setPowerLoading(false);
    }
  };
  const nextBatch = useCallback(async (id: string, legs: Leg[], key: string) => {
    if (parBusy.current) return;
    parBusy.current = true;
    try {
      openLine(key);
      type Answer = { session?: { id: string; status: string; total_dialed?: number; total_connects?: number }; legs?: Leg[]; leads_dialed?: number; line?: boolean; full?: boolean; error?: string };
      const ask = (again = false) => fetch(`/api/dialer/parallel-session/${id}/batch`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ exclude_lead_ids: leaveOut(legs, again), line_key: key }) });
      let res = await ask();
      // The call before this one is still being closed.
      for (let i = 0; res.status === 400 && i < 3; i += 1) { await new Promise((r) => window.setTimeout(r, 900)); res = await ask(); }
      let json = (await res.json().catch(() => ({}))) as Answer;
      // The list is through. Now those whose phone we stopped, because someone else picked up first.
      if (res.ok && (json.leads_dialed ?? 0) === 0 && comesBack(legs).size > 0) { res = await ask(true); json = (await res.json().catch(() => ({}))) as Answer; }
      if (res.ok && json.line === false) closeLine();
      if (!res.ok) { setPar((p) => (p ? { ...p, paused: true, note: (res.status === 429 || res.status === 403) && json.error ? json.error : 'The next calls could not start. Press Resume to try again.' } : p)); return; }
      if ((json.leads_dialed ?? 0) === 0) { closeLine(); setPar((p) => (p ? { ...p, finished: true, note: `Everyone in this round was called${(queue?.groups.ready.count ?? 0) > 200 ? '. Start again to go on with the next people' : ''}.` } : p)); return; }
      setPar((p) => (p && json.session ? { ...p, status: json.session.status, dialed: json.session.total_dialed ?? p.dialed, connects: json.session.total_connects ?? p.connects, legs: [...(json.legs ?? []), ...p.legs], note: json.full ? 'Not every line could start, because many calls are going on. Those people are called in the next round.' : null } : p));
    } catch {
      setPar((p) => (p ? { ...p, paused: true, note: 'The next calls could not start. Check your connection, then press Resume.' } : p));
    } finally {
      parBusy.current = false;
    }
  }, [queue?.groups.ready.count, openLine, closeLine]);
  const stopParallel = () => {
    if (!par) return;
    setAutoAnswer(false);
    closeLine();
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
  const liveId = live ? call?.id ?? null : null;
  // Ask the server where each line stands, about once a second.
  useEffect(() => {
    if (!parId || !parLive) return undefined;
    const ask = () => {
      void fetch(`/api/dialer/parallel-session/${parId}`, { credentials: 'same-origin' })
        .then((res) => (res.ok ? res.json() : null))
        .then((json: { session?: { id: string; status: string; total_dialed?: number; total_connects?: number }; legs?: Leg[] } | null) => { if (json) applyPar(json); })
        .catch(() => undefined);
    };
    // At once when somebody comes on the line, so their details are there while you greet them.
    if (liveId) ask();
    const timer = window.setInterval(ask, 1200);
    return () => window.clearInterval(timer);
  }, [parId, parLive, liveId, applyPar]);
  // Leaving the page ends the session, so no calls keep going without you.
  useEffect(() => () => {
    if (parId) { setAutoAnswer(false); closeLine(); void fetch(`/api/dialer/parallel-session/${parId}/end`, { method: 'POST', credentials: 'same-origin', keepalive: true }).catch(() => undefined); }
  }, [parId, setAutoAnswer, closeLine]);

  const batchNo = par?.legs.reduce((m, l) => Math.max(m, l.batch_number), 0) ?? 0;
  const batchLegs = par ? par.legs.filter((l) => l.batch_number === batchNo) : [];
  const winner = batchLegs.find((l) => l.is_winner) ?? null;
  // The connected line stays "connected" in the records; the round is over once the server has let the session go.
  const legOver = (l: Leg) => !LEG_OPEN.has(l.status) || (l.is_winner && l.status === 'connected' && (Boolean(l.hangup_cause) || par?.status === 'active'));
  const batchOpen = batchLegs.some((l) => !legOver(l));
  const resultSavedNow = Boolean(saveState?.ok && result);
  const sessionEnded = session?.phase === 'ended';
  // Start the next calls when this round is over: nobody picked up, or the result of the conversation was saved.
  const parNextKey = !par || par.paused || par.finished || live ? '' :
    session && sessionEnded ? (resultSavedNow || ((session.talked === 0 || voicemailEnd) && !result && !notes.trim()) ? `call-${session.key}` : '') :
    !session && batchLegs.length > 0 && !batchOpen ? `batch-${batchNo}` : '';
  // Read when the time comes. The state of the round is asked every second, and that must not start the wait again.
  const roundRef = useRef<{ legs: Leg[]; key: string; session: number | null }>({ legs: [], key: '', session: null });
  useEffect(() => { roundRef.current = { legs: par?.legs ?? [], key: par?.key ?? '', session: session?.key ?? null }; });
  useEffect(() => {
    if (!parNextKey || !parId || parAdvanced.current === parNextKey) return undefined;
    const timer = window.setTimeout(() => {
      parAdvanced.current = parNextKey;
      const now = roundRef.current;
      if (now.session !== null) { setDismissed(now.session); setSession(null); }
      void nextBatch(parId, now.legs, now.key);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [parNextKey, parId, nextBatch]);

  // With several lines, ticked leads (or else your queue) are called together. One ticked lead is a plain call.
  const startDialing = () => { if (lines > 1 && picked.size !== 1) void startParallel(); else void startPower(); };

  // When the server connects a picked-up line, load who that is.
  const winnerLead = winner?.lead_id ?? null;
  useEffect(() => {
    if (!winnerLead) return undefined;
    let alive = true;
    void fetch(`/api/v2/leads?page=0&id=${winnerLead}`, { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { leads?: Lead[] } | null) => { if (alive && data?.leads?.[0]) setLead(data.leads[0]); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [winnerLead]);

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
      void loadQueue();
    } catch {
      setLeadState({ ok: false, text: 'We could not save this lead. Check your connection and try again.' });
    } finally {
      setLeadSaving(false);
    }
  };

  const save = async (thenStop = false) => {
    // The result is saved once the call is over. During the call only the notes are.
    const outcome = session?.phase === 'ended' ? result : null;
    if (!session || saving || (!outcome && !notes.trim())) return;
    if (outcome === 'callback' && !callbackAt) {
      setSaveState({ ok: false, text: 'Choose a date and time for the call back.' });
      return;
    }
    const meeting = outcome === 'meeting_booked' ? pickedTime(meetingAt) : null;
    setSaving(true);
    setSaveState(null);
    try {
      const id = await recordId();
      if (!id) throw new Error('not found');
      const res = outcome
        ? await fetch(`/api/calls/${id}/disposition`, {
            method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              disposition: outcome,
              notes: notes.trim() || undefined,
              callback_at: outcome === 'callback' ? new Date(callbackAt).toISOString() : undefined,
              meeting_at: meeting?.toISOString(),
            }),
          })
        : await fetch(`/api/calls/${id}/notes`, {
            method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ notes: notes.trim() }),
          });
      if (!res.ok) throw new Error(String(res.status));
      setSaveState({ ok: true, text: outcome ? 'Saved' : 'Notes saved' });
      if (meeting) meetingSaved({ id, at: meeting, who: callName ?? phoneInfo(callNumber).text, number: callNumber });
      if (outcome) track('call_dispositioned', { disposition: safeSlug(outcome), source: 'dialer', mode: par ? 'parallel' : power ? 'power' : 'manual' });
      if (outcome) {
        setLog((l) => l.map((c) => (c.key === String(session.key) ? { ...c, result: outcome, name: session.leadName ?? c.name } : c)));
        const going = (power && !power.finished && !power.paused) || (par && !par.finished);
        if (thenStop || !going) {
          if (thenStop) { stopPower(); if (par) stopParallel(); }
          setDismissed(session.key);
          setSession(null);
        }
      }
    } catch {
      setSaveState({ ok: false, text: 'We could not save this yet. Check your connection and try again.' });
    } finally {
      setSaving(false);
    }
  };

  // The call timer ticks only while someone is on the line.
  const talking = session?.phase === 'active' || session?.phase === 'held';
  const liveWords = useLiveWords(session?.key ?? null, talking, async () => (par ? winner?.call_id ?? null : findCallRecord()));
  // Who picked up: a person, their voicemail, or a phone that asks who is calling.
  const machine = session?.direction === 'outgoing' ? machineHeard(liveWords.words) : null;
  const wide = useWide();
  const sideNow = side === 'script' && wide ? 'lead' : side === 'words' && !liveWords.on && !liveWords.needsRecording ? 'lead' : side;
  const heard = [...liveWords.words].reverse().find((w) => w.who !== 'you') ?? null;
  // They pushed back: your own answer opens by itself until you close it or the talk moves on.
  const answers = useAnswers();
  const [answered, setAnswered] = useState('');
  const last = lastObjection(liveWords.words);
  const pushBack = last && answered !== `${session?.key}:${last.id}` ? last : null;
  const inProgress = Boolean(session && session.phase !== 'ended');
  useFocusMode(Boolean(session || power || par));
  const router = useRouter();
  /** Several lines at once, when the plan has it; otherwise say which plan does. */
  const chooseParallel = () => {
    if (allows(limits, 'parallel')) { if (lines === 1) setLines(Math.min(3, limits.lines)); return; }
    toast(`The parallel dialer is part of the ${plansWith('parallel')} plan.`, { action: { label: 'See plans', onClick: () => router.push('/v2/billing') } });
  };
  useEffect(() => {
    if (!inProgress) return undefined;
    queueMicrotask(() => setNow(Date.now()));
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [inProgress]);
  const waitingToConnect = session?.phase === 'dialing' || session?.phase === 'ringing';
  const rangFor = call && waitingToConnect ? formatDuration(Math.max(0, Math.floor(((now || call.startedAt) - call.startedAt) / 1000))) : '';

  const ended = session?.phase === 'ended';
  // Your line dropped in the middle of a round: no more calls until you say so.
  const lineWasOpen = useRef(false);
  useEffect(() => {
    if (openLineState === 'ready') { lineWasOpen.current = true; return; }
    if (openLineState === 'off' && lineWasOpen.current && parLive) {
      lineWasOpen.current = false;
      queueMicrotask(() => setPar((p) => (p && !p.finished && !p.paused ? { ...p, paused: true, note: 'Your line was cut, so no one else is called. Check your internet, then press Resume.' } : p)));
    }
    if (!parLive) lineWasOpen.current = false;
  }, [openLineState, parLive]);
  const refreshKey = `${session?.key ?? 0}-${ended ? 1 : 0}-${par?.dialed ?? 0}`;
  useEffect(() => { queueMicrotask(() => void loadNumbers()); }, [loadNumbers, refreshKey]);
  // Read again after each call and every minute, so people move in and out of calling hours by themselves.
  useEffect(() => {
    queueMicrotask(() => void loadQueue());
    const timer = window.setInterval(() => void loadQueue(), 60_000);
    return () => window.clearInterval(timer);
  }, [loadQueue, refreshKey]);
  // ── Leaving your recorded message on their voicemail ───────────
  const canLeave = Boolean(talking && message && session?.direction === 'outgoing');
  const leavingNow = Boolean(leaving && leaving.key === session?.key);
  const leaveMessage = async () => {
    if (!canLeave || leavingNow || !session) return;
    const key = session.key;
    setLeaving({ key, until: null });
    const wasMuted = Boolean(call?.muted);
    // Your own voice stays out of the message.
    if (!wasMuted) toggleMute();
    try {
      const id = await recordId();
      const res = await fetch('/api/v2/voicemail-drop', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ call: id }) });
      const json = (await res.json().catch(() => ({}))) as { seconds?: number; error?: string };
      if (!res.ok || !json.seconds) throw new Error(json.error ?? 'Your message could not be played. Say it yourself after the beep.');
      setLeaving({ key, until: Date.now() + (json.seconds + 1.5) * 1000 });
      setResult('voicemail');
      setSaveState(null);
    } catch (err) {
      setLeaving(null);
      if (!wasMuted) toggleMute();
      toast.error(err instanceof Error && err.message ? err.message : 'Your message could not be played. Say it yourself after the beep.');
    }
  };
  // The call ends when the message is over.
  const leaveUntil = leavingNow && talking ? leaving?.until ?? null : null;
  useEffect(() => {
    if (leaveUntil === null) return undefined;
    const timer = window.setTimeout(hangup, Math.max(0, leaveUntil - Date.now()));
    return () => window.clearTimeout(timer);
  }, [leaveUntil, hangup]);
  // The result is known, so it is saved without asking and the list moves on.
  useEffect(() => {
    if (!ended || !leavingNow || !leaving?.until || leftSaved.current === leaving.key || result !== 'voicemail' || saving) return;
    leftSaved.current = leaving.key;
    queueMicrotask(() => void save());
  });
  useEffect(() => {
    if (!ended || machine !== 'voicemail' || sessionKey === null) return;
    queueMicrotask(() => setLog((l) => l.map((c) => (c.key === String(sessionKey) && c.result === 'connected' ? { ...c, result: 'got_voicemail' } : c))));
  }, [ended, machine, sessionKey]);
  // In a round, ending a voicemail is no conversation: the next person comes at once.
  const endCall = () => { if (par && machine === 'voicemail' && !leavingNow && untouched) skipVoicemail(); else hangup(); };
  const closeCall = () => { if (session) setDismissed(session.key); setSession(null); };

  const togglePick = (id: string) => setPicked((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  // One key for each action. Keys are ignored while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (typing(e.target)) { if (e.key === 'Escape') (e.target as HTMLElement).blur(); return; }
      if (keysBlocked() || e.key.toLowerCase() === 'g') return;
      const k = e.key.toLowerCase();
      const pickResult = () => {
        const idx = Number(k) - 1;
        if (!(idx >= 0 && idx < RESULTS.length)) return false;
        e.preventDefault(); setResult(RESULTS[idx].key); setSaveState(null);
        return true;
      };
      if (talking) {
        if (k === 'm') { e.preventDefault(); toggleMute(); }
        else if (k === 'o') { e.preventDefault(); toggleHold(); }
        else if (k === 'k') { e.preventDefault(); setKeypad((v) => !v); }
        else if (k === ' ') { e.preventDefault(); endCall(); }
        else if (k === 'n') { e.preventDefault(); notesRef.current?.focus(); }
        else if (k === 'v' && canLeave) { e.preventDefault(); void leaveMessage(); }
        // With the keypad open, digits go to the other side (menus that say "press 1").
        else if (keypad && /^[0-9*#]$/.test(k)) { e.preventDefault(); sendDigit(k); }
        else pickResult();
      } else if (session?.phase === 'dialing') {
        if (k === ' ') { e.preventDefault(); hangup(); }
      } else if (session?.phase === 'ringing') {
        if (k === 'enter' || k === 'a') { e.preventDefault(); answer(); } else if (k === 'd') { e.preventDefault(); decline(); }
      } else if (ended) {
        if (pickResult()) return;
        if (k === 'n') { e.preventDefault(); notesRef.current?.focus(); }
        else if (k === 'enter' && (result || notes.trim())) { e.preventDefault(); void save(); }
      } else if (!session && !power && !par && !openLead) {
        const at = rows[cursor];
        if (k === 'p') { e.preventDefault(); startDialing(); }
        else if (k === '/') { e.preventDefault(); document.getElementById('dialer-search')?.focus(); }
        else if (k === 'j' || k === 'arrowdown') { e.preventDefault(); setCursor((c) => Math.min(rows.length - 1, c + 1)); }
        else if (k === 'k' || k === 'arrowup') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
        else if (k === 'enter' && at && !(e.target instanceof HTMLElement && e.target.closest('button,a'))) { e.preventDefault(); setOpenLead(at); }
        else if (k === 'x' && at) { e.preventDefault(); togglePick(at.id); }
        else if (k === 'c' && at) { e.preventDefault(); callLead(at); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ── What is on screen ──────────────────────────────────────────
  const person: Lead | null = session?.known || (par && winner?.lead_id) ? lead : null;
  const known = Boolean(session?.known || (par && winner?.lead_id));
  const callNumber = par && winner ? winner.phone : session?.number ?? '';
  const callName = par && winner ? winner.lead_name : session?.leadName ?? null;
  const callInfo = phoneInfo(callNumber);
  const callPlace = [callInfo.place, timeThere(callInfo.timeZone)].filter(Boolean).join(', ');
  const hiddenCaller = callNumber === 'Hidden number';
  const timer = !session || !call ? '' :
    talking ? formatDuration(talkSeconds(call, now || call.answeredAt || call.startedAt)) :
    ended && session.talked > 0 ? formatDuration(session.talked) : '';
  const phaseText = session?.phase === 'held' ? 'On hold' : session?.phase === 'active' ? 'Connected' : session?.outcome ?? 'Call ended';
  const before = callsWith(allCalls, callNumber).filter((c) => new Date(c.at).getTime() < (session?.key ?? 0) - 1000).slice(0, 6);

  const finishedLegs: SessionCall[] = (par?.legs ?? []).filter(legOver)
    .map((l) => ({ key: l.id, name: l.lead_name, phone: l.phone, result: l.is_winner ? 'connected' : l.status === 'voicemail' ? 'got_voicemail' : l.status === 'canceled' || neverPlaced(l) ? 'stopped' : 'no_answer', at: null }));
  // The running list, in calling order: finished, live now, then who waits.
  const listLines: ListLine[] = [];
  if (power) {
    power.queue.forEach((l, i) => {
      const isNow = i === power.index && !power.finished;
      const placed = isNow && power.stage === 'on_call' && session !== null && session.key !== power.fromKey;
      if (i > power.index + 40 || i < power.index - 60) return;
      const result = i < power.index || power.finished || (placed && session?.phase === 'ended') ? log.find((c) => c.phone === l.phone)?.result : undefined;
      listLines.push({
        key: l.id, name: l.name, phone: l.phone ?? '', company: l.company,
        ...(isNow && !power.paused && !(placed && session?.phase === 'ended') ? { state: placed && session?.phase !== 'dialing' ? 'talk' as const : 'ring' as const, label: placed && session?.phase !== 'dialing' ? 'Connected' : placed ? 'Ringing' : 'Calling', time: placed ? rangFor : '' }
          : i > power.index || (isNow && !placed) ? { state: 'wait' as const, label: i === power.index + (isNow && !placed ? 0 : 1) ? 'Next' : 'Waiting' }
            : { state: 'over' as const, label: 'Not called', result }),
      });
    });
  } else if (par) {
    [...par.legs].sort((a, b) => a.batch_number - b.batch_number).forEach((l) => listLines.push({
      key: l.id, name: l.lead_name, phone: l.phone, company: null,
      state: legOver(l) ? 'over' : l.status === 'connected' ? 'talk' : 'ring', label: LEG_TEXT[l.status] ?? 'Calling',
      result: finishedLegs.find((f) => f.key === l.id)?.result,
    }));
    const called = new Set(par.legs.map((l) => l.lead_id));
    (par.list ?? []).filter((l) => !called.has(l.id)).forEach((l) => listLines.push({ key: l.id, name: l.name, phone: l.phone ?? '', company: l.company, state: 'wait', label: 'Waiting' }));
    // Their phone was stopped because someone else picked up first: they are called once more at the end.
    const back = par.finished ? new Set<string>() : comesBack(par.legs);
    (par.list ?? []).filter((l) => back.has(l.id)).forEach((l) => listLines.push({ key: `again-${l.id}`, name: l.name, phone: l.phone ?? '', company: l.company, state: 'wait', label: 'Again later' }));
  }
  const listLeft = power ? Math.max(0, power.queue.length - power.index - 1 + (power.stage === 'dialing' && power.paused ? 1 : 0)) : par?.list ? listLines.filter((l) => l.state === 'wait').length : null;
  const spokeCount = par ? par.connects : log.filter((c) => !['no_answer', 'voicemail', 'got_voicemail', 'missed', 'stopped'].includes(c.result)).length;
  const upNext = power ? power.queue.slice(power.index + (power.stage === 'on_call' || session || power.paused ? 1 : 0), power.index + 14) : [];

  // The same day as on Home: a night shift is not cut at midnight.
  const clock = new Date().getTime();
  const shift = workDay((allCalls ?? []).filter((c) => c.direction === 'outgoing').map((c) => Date.parse(c.at)), clock, midnightOf(clock));
  const todayCalls = (allCalls ?? []).filter((c) => Date.parse(c.at) >= shift.from);
  const resting = (n: { today: number; cap: number }) => n.today >= n.cap;

  const pauseButton = par ? (
    !par.finished && <button type="button" className="btn btn-lg" onClick={() => pauseParallel(!par.paused)}>{par.paused ? <><Play size={15} aria-hidden="true" />Resume</> : <><Pause size={15} aria-hidden="true" />{live ? 'Pause after this call' : 'Pause'}</>}</button>
  ) : power && !power.finished ? (
    power.paused
      ? (power.retry
          ? <button type="button" className="btn btn-lg" onClick={retryLead} disabled={live}>Try this lead again</button>
          : <button type="button" className="btn btn-lg btn-primary" onClick={resumeList} disabled={live}><Play size={15} aria-hidden="true" />Resume</button>)
      : <button type="button" className="btn btn-lg" onClick={() => { powerRun.current += 1; setCountdown(null); setPower({ ...power, paused: true }); }}><Pause size={15} aria-hidden="true" />{live ? 'Pause after this call' : 'Pause'}</button>
  ) : null;
  const notice = powerError ?? (power
    ? (power.finished ? (power.skipped > 0 ? `The list is done. ${power.skipped === 1 ? 'One person was' : `${power.skipped} people were`} left out: on your Do Not Call list, outside calling hours, or a number that cannot be called.` : 'Everyone in this list was called.') : power.note ? power.note : power.paused ? 'Paused. No new call starts until you resume.' : readyForNext ? `Next call in ${countdown ?? GAP_SECONDS}…` : null)
    : par ? (par.note ?? (par.paused ? 'Paused. No new calls start until you resume.' : null)) : null);
  const noticeBad = Boolean(powerError || power?.note || (par?.note && !par.finished));
  const strip = notice && (
    <div role="status" className={`strip ${noticeBad ? 'bad' : ''}`}>
      <span>{notice}</span>
      {powerError && <button type="button" className="btn btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setPowerError(null)}>Close</button>}
    </div>
  );

  const dialing = Boolean(par || power);
  const done = par ? par.dialed : power ? Math.min(power.index + (power.finished ? 0 : 1), power.queue.length) : 0;
  const stopButton = dialing && <button type="button" className="btn btn-lg btn-danger-text" onClick={() => { if (par) stopParallel(); else stopPower(); }}><Square size={14} aria-hidden="true" />{par?.finished || power?.finished ? 'Close' : 'Stop dialing'}</button>;
  // On a phone the header has no room for these, so they sit under the list.
  const footSession = <div className="foot-session">{pauseButton}{stopButton}</div>;
  const dialHeader = (
    <PageHeader title="Dialer" sub={par ? `${par.dialed} called, ${par.connects} ${par.connects === 1 ? 'conversation' : 'conversations'}` : power ? `Lead ${done} of ${power.queue.length}` : 'Calling one person'}>
      {pauseButton}
      {power && !power.finished && <button type="button" className="btn btn-lg keep-wide" onClick={nextLead} disabled={live || (power.stage === 'dialing' && !power.paused)}><SkipForward size={15} aria-hidden="true" />Next lead</button>}
      {stopButton}
    </PageHeader>
  );

  const drawer = (
    <LeadDrawer
      lead={openLead} onClose={() => setOpenLead(null)}
      onSaved={() => { void loadQueue(); if (openLead) void fetch(`/api/v2/leads?page=0&id=${openLead.id}`, { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).then((d: { leads?: Lead[] } | null) => { if (!d?.leads?.[0]) return; setOpenLead((o) => (o?.id === d.leads![0].id ? d.leads![0] : o)); if (lead?.id === d.leads[0].id) { setLead(d.leads[0]); setSession((v) => (v ? { ...v, leadName: d.leads![0].name ?? v.leadName } : v)); } }).catch(() => undefined); }}
      onDelete={async (id) => {
        const res = await sendLead('POST', { action: 'delete', ids: [id] });
        if (!res.ok) { toast.error(res.error); return; }
        setOpenLead(null);
        toast('Lead deleted', { action: { label: 'Undo', onClick: () => { void sendLead('POST', { action: 'restore', ids: [id] }).then(() => loadQueue()); } } });
        void loadQueue();
      }}
      onCall={live ? undefined : (l) => { setOpenLead(null); callLead(l); }}
    />
  );

  // 1. Lines are ringing.
  const parWaiting = Boolean(par && !par.finished && (!session || waitingToConnect));
  if (parWaiting || (session && waitingToConnect)) {
    const lanes: StageLane[] = parWaiting
      ? batchLegs.map((l) => ({ key: l.id, name: l.lead_name, phone: l.phone, company: null, state: l.is_winner && legOver(l) ? 'Call ended' : LEG_TEXT[l.status] ?? 'Calling', kind: l.status === 'voicemail' ? 'voicemail' : 'ring', over: legOver(l), time: '' }))
      : [{ key: String(session!.key), name: session!.leadName, phone: session!.number, company: lead?.phone === session!.number ? lead.company : null, state: session!.phase === 'ringing' ? 'Calling you' : 'Ringing', kind: 'ring', over: false, time: rangFor }];
    const incoming = !parWaiting && session?.phase === 'ringing';
    return (
      <div className="fit">
        {dialHeader}
        <div className="bleed">{strip}</div>
        {dialing && !incoming ? (
          <>
            <LiveList lines={listLines} left={listLeft} spoke={spokeCount} />
            <div className="live-foot bleed">
              <span className="live-hint"><Mic size={15} aria-hidden="true" />{!par ? 'You hear them when they pick up' : openLineState === 'opening' ? 'Opening your line' : openLineState === 'ready' ? 'Your line is open. You hear whoever picks up at once' : 'The first person who picks up is connected to you'}</span>
              {!par && session && <button type="button" className="btn btn-lg btn-danger-text" onClick={hangup}><PhoneOff size={16} aria-hidden="true" />Cancel call<kbd>Space</kbd></button>}
              {footSession}
            </div>
          </>
        ) : <>
        <RingingStage lanes={lanes} title={incoming ? 'Someone is calling' : 'Listening'} text={incoming ? 'Answer when you are ready' : lanes.length > 1 ? 'First to answer comes to you' : 'You hear them when they pick up'}>
          {!parWaiting && (incoming ? (
            <>
              <button type="button" className="btn btn-xl btn-answer" onClick={answer}><Phone size={17} aria-hidden="true" />Answer<kbd>A</kbd></button>
              <button type="button" className="btn btn-xl lc-end" onClick={decline}><PhoneOff size={17} aria-hidden="true" />Decline<kbd>D</kbd></button>
            </>
          ) : <button type="button" className="btn btn-xl lc-end" onClick={hangup}><PhoneOff size={17} aria-hidden="true" />Cancel call<kbd>Space</kbd></button>)}
        </RingingStage>
        <div className="one bleed">
          <div className="h-line"><h2>Earlier with them</h2></div>
          <LeadTimeline key={callNumber} number={callNumber} leadId={person?.id} until={session ? session.key - 1000 : undefined} empty="You have not spoken before." />
        </div>
        </>}
      </div>
    );
  }

  // 2. Someone is on the line, or the call just ended.
  if (session) {
    const going = Boolean((power && !power.finished && !power.paused) || (par && !par.finished));
    const others = par ? batchLegs.filter((l) => !l.is_winner) : [];
    return (
      <div className="fit">
        <header className={`lc-head bleed ${ended ? 'over' : ''}`} aria-live="polite">
          <Avatar name={callName} size={56} />
          <div className="min-w-0">
            <h1 className="truncate">{callName ?? callInfo.text}</h1>
            <div className="lc-sub">
              {hiddenCaller ? <span>They called you at {new Date(session.key).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
                : <><Flag code={callInfo.country} width={18} /><span>{[person?.company, callPlace].filter(Boolean).join(', ') || (callName ? callInfo.text : '')}</span></>}
            </div>
          </div>
          <div className="lc-time num"><b>{timer}</b><span>{phaseText}</span></div>
          {talking && call && (
            <>
              <button type="button" className="btn btn-lg lc-btn" aria-pressed={call.muted} onClick={toggleMute}>{call.muted ? <MicOff size={16} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}{call.muted ? 'Unmute' : 'Mute'}<kbd>M</kbd></button>
              <button type="button" className="btn btn-lg lc-btn" aria-pressed={session.phase === 'held'} onClick={toggleHold}>{session.phase === 'held' ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}{session.phase === 'held' ? 'Resume' : 'Hold'}<kbd>O</kbd></button>
              <button type="button" className="btn btn-lg lc-btn" aria-pressed={keypad} onClick={() => setKeypad((v) => !v)}><Grip size={16} aria-hidden="true" />Keypad<kbd>K</kbd></button>
              <Pop label="Sound and line" width={360} triggerClass="btn btn-lg lc-btn" trigger={<><LineBars quality={quality} dark /><span className="lc-word">Sound</span></>}><SoundPanel /></Pop>
              <button type="button" className="btn btn-lg lc-end" onClick={endCall}><PhoneOff size={16} aria-hidden="true" />End call<kbd>Space</kbd></button>
            </>
          )}
          {ended && /^\+\d{8,15}$/.test(callNumber) && (
            <Link href="/v2/texts" className="btn btn-lg lc-btn no-underline" onClick={() => { try { sessionStorage.setItem('gd_v2_text_number', callNumber); } catch { /* the Inbox opens as usual */ } }}><MessageSquare size={16} aria-hidden="true" />Text</Link>
          )}
          {ended && <button type="button" className="btn btn-lg lc-btn" onClick={closeCall}><X size={16} aria-hidden="true" />Close</button>}
        </header>
        {talking && (leavingNow || machine) ? (
          <div className="heard heard-vm bleed" role="status">
            {machine === 'screening' && !leavingNow ? <ShieldCheck size={20} aria-hidden="true" /> : <Voicemail size={20} aria-hidden="true" />}
            {leavingNow ? <span>Leaving your message{leaveUntil ? <>, <b className="num">{Math.max(0, Math.ceil((leaveUntil - now) / 1000))}</b> seconds left. The call ends by itself</> : ''}.</span>
              : machine === 'screening' ? <span>Their phone asks who is calling. Say your name and why you call.</span>
                : <><span>This is their voicemail.{message ? ' Wait for the beep.' : ''}</span>{message ? <button type="button" className="btn btn-primary" onClick={() => void leaveMessage()}>Leave my message<kbd>V</kbd></button> : limits.callTools && <Link href="/v2/settings" className="link">Record a message to leave here with one key</Link>}</>}
          </div>
        ) : talking && heard ? <div className="heard bleed"><i aria-hidden="true" /><span>{heard.text}</span></div> : null}
        {talking && !machine && pushBack && <AnswerNow of={pushBack.key} answers={answers} name={callName} company={person?.company ?? null} onClose={() => setAnswered(`${session?.key}:${pushBack.id}`)} />}
        {(notice || dialing) && (
          <div className={`strip bleed ${noticeBad ? 'bad' : ''}`} role="status">
            {notice ? <span>{notice}</span> : power ? <span>Lead {done} of {power.queue.length}</span> : <b className="font-semibold">Your other lines</b>}
            {others.map((l) => <span key={l.id}>{l.status === 'voicemail' ? <Voicemail size={15} color="var(--wait)" aria-hidden="true" /> : LEG_OPEN.has(l.status) ? <Phone size={15} color="var(--violet)" aria-hidden="true" /> : <PhoneOff size={15} color="var(--mute)" aria-hidden="true" />}{l.lead_name ?? phoneInfo(l.phone).text}, {(LEG_TEXT[l.status] ?? '').toLowerCase()}</span>)}
            {going && !notice && <span className="mute" style={{ marginLeft: 'auto' }}>{par && talking && winner?.status !== 'connected' ? 'Checking if this is a voicemail' : 'Nothing else rings until you save'}</span>}
          </div>
        )}
        <div className="lc bleed">
          <section>
            <div className="side-tabs"><Tabs label="Beside the call" value={sideNow} onChange={setSide} options={[{ value: 'lead' as const, label: 'Lead' }, ...(wide ? [] : [{ value: 'script' as const, label: 'Script' }]), ...(liveWords.on || liveWords.needsRecording ? [{ value: 'words' as const, label: 'Words' }] : [])]} /></div>
            {sideNow === 'words' ? <WordList needsRecording={liveWords.needsRecording} words={liveWords.words} them={callName?.split(' ')[0] ?? 'Them'} /> : sideNow === 'script' ? <div className="flex flex-col gap-5"><AnswerList answers={answers} name={callName} company={person?.company ?? null} /><ScriptCard name={callName} company={person?.company ?? null} /></div> : <>
            {before[0] && <div className="lasttime"><b>Last time</b><span><Result value={resultOf(before[0])} note={ago(before[0].at).toLowerCase()} /></span>{(before[0].notes || before[0].summary) && <p>{before[0].notes || before[0].summary}</p>}</div>}
            {splitNotes(person?.notes).own && <div className="lasttime"><b>About them</b><p>{splitNotes(person?.notes).own}</p></div>}
            <div className="h-line" style={{ alignItems: 'center' }}>
              <h2>Details</h2>
              {person && <button type="button" className="btn btn-sm btn-ghost" style={{ marginLeft: 'auto', color: 'var(--violet)' }} onClick={() => setOpenLead(person)}><Pencil size={14} aria-hidden="true" />Edit</button>}
            </div>
            <dl className="facts">
              <div><dt>Phone</dt><dd>{hiddenCaller ? 'Not shown by the caller' : <PhoneNumber value={callNumber} copy />}</dd></div>
              {person && (
                <>
                  <div><dt>Company</dt><dd>{person.company ?? <button type="button" className="link" onClick={() => setOpenLead(person)}>Add company</button>}</dd></div>
                  <div><dt>Title</dt><dd>{person.title ?? <button type="button" className="link" onClick={() => setOpenLead(person)}>Add title</button>}</dd></div>
                  <div><dt>Status</dt><dd><StatusTag status={person.status} /></dd></div>
                </>
              )}
              {session.direction === 'outgoing' && callerId && !par && <div><dt>They see</dt><dd><PhoneNumber value={callerId} /></dd></div>}
            </dl>
            {!known && /^\+\d{7,15}$/.test(session.number) && (
              <form onSubmit={saveLead} className="mb-6 flex flex-col gap-2">
                <div className="h15">Save this person</div>
                <label htmlFor="new-lead-name" className="sr-only">Name</label>
                <input id="new-lead-name" value={newName} onChange={(e) => { setNewName(e.target.value); setLeadState(null); }} placeholder="Name" autoComplete="off" className="field" />
                <label htmlFor="new-lead-company" className="sr-only">Company (optional)</label>
                <input id="new-lead-company" value={newCompany} onChange={(e) => setNewCompany(e.target.value)} placeholder="Company (optional)" autoComplete="off" className="field" />
                <button type="submit" className="btn" disabled={leadSaving || !newName.trim()}>{leadSaving ? 'Saving…' : 'Save as lead'}</button>
                {leadState && !leadState.ok && <div role="alert" className="text-[var(--bad)]">{leadState.text}</div>}
              </form>
            )}
            {leadState?.ok && <div role="status" className="mb-4 text-[var(--ok)]">{leadState.text}</div>}
            <h2 className="h15" style={{ marginBottom: 12 }}>History</h2>
            {hiddenCaller ? <p className="mute m-0">This caller hides their number.</p> : <LeadTimeline key={callNumber} number={callNumber} leadId={person?.id} until={session ? session.key - 1000 : undefined} empty="This is your first call with them." />}
            </>}
          </section>
          <section>
            {keypad && talking && <div style={{ maxWidth: 280 }}><Keypad onKey={sendDigit} /></div>}
            <div className="lc-notes">
              <div className="flex items-center gap-2"><label htmlFor="dialer-notes" className="h15">Notes</label><kbd>N</kbd></div>
              <textarea id="dialer-notes" ref={notesRef} value={notes} onChange={(e) => { setNotes(e.target.value.slice(0, 5000)); setSaveState(null); }} placeholder="What did you learn?" />
            </div>
            <div className="flex flex-col gap-2.5">
              <h2 className="h15">How did it go?</h2>
              <div className="outcomes">
                {RESULTS.map((o, i) => (
                  <button key={o.key} type="button" className="btn" aria-pressed={result === o.key} onClick={() => { setResult(result === o.key ? null : o.key); setSaveState(null); }}>
                    <o.icon size={16} aria-hidden="true" />{o.label}<kbd>{i + 1}</kbd>
                  </button>
                ))}
              </div>
              {result === 'callback' && <WhenField id="dialer-callback" label="Call back on" value={callbackAt} onChange={(v) => { setCallbackAt(v); setSaveState(null); }} number={callNumber} />}
              {result === 'meeting_booked' && <WhenField id="dialer-meeting" label="When is the meeting? You can leave it empty." value={meetingAt} onChange={(v) => { setMeetingAt(v); setSaveState(null); }} number={callNumber} />}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {ended ? (
                <>
                  <button type="button" className="btn btn-lg btn-primary" onClick={() => void save()} disabled={saving || (!result && !notes.trim())}>
                    {saving ? 'Saving…' : !result ? 'Save notes' : going ? (par ? `Save and dial next ${lines}` : 'Save and dial next') : 'Save'}<kbd>Enter</kbd>
                  </button>
                  {going && result && <button type="button" className="btn btn-lg" disabled={saving} onClick={() => void save(true)}>Save and stop</button>}
                </>
              ) : (
                <>
                  <button type="button" className="btn btn-lg" onClick={() => void save()} disabled={saving || !notes.trim()}>{saving ? 'Saving…' : 'Save notes'}</button>
                  {result === 'voicemail' && canLeave && !leavingNow && machine !== 'voicemail' && <button type="button" className="btn btn-lg" onClick={() => void leaveMessage()}><Voicemail size={16} aria-hidden="true" />Leave my message<kbd>V</kbd></button>}
                  {result && !leavingNow && <span className="mute">Your result is saved when the call ends and you press Enter.</span>}
                </>
              )}
              {pauseButton}
              {saveState && <span role={saveState.ok ? 'status' : 'alert'} style={{ color: saveState.ok ? 'var(--ok)' : 'var(--bad)' }}>{saveState.text}</span>}
              {upNext.length > 0 && <span className="mute ml-auto truncate">Next: {upNext.slice(0, 3).map((l) => l.name ?? phoneInfo(l.phone).text).join(', ')}</span>}
            </div>
            {wide && <div className="lc-script"><AnswerList answers={answers} name={callName} company={person?.company ?? null} /><h2 className="h15">Script</h2><ScriptCard name={callName} company={person?.company ?? null} /></div>}
          </section>
        </div>
        {drawer}
      </div>
    );
  }

  // 3. A list is running, between two calls or paused.
  if (dialing) {
    return (
      <div className="fit">
        {dialHeader}
        <div className="bleed">{strip}</div>
        {listLines.length > 0 ? <LiveList lines={listLines} left={listLeft} spoke={spokeCount} />
          : par?.finished ? <div className="flex flex-col items-center gap-3 py-8"><Pic name="queue" width={230} /><p className="mute m-0">Everyone was called. Close this to go back to your queue.</p></div> : <p className="mute m-0 py-6">Starting the calls…</p>}
        <div className="live-foot foot-session bleed">{pauseButton}{stopButton}</div>
      </div>
    );
  }

  // 4. The queue.
  const typed = number.replace(/[^\d+]/g, '');
  const typedInfo = phoneInfo(typed.startsWith('+') ? typed : typed.length === 10 ? `+1${typed}` : typed.length === 11 && typed.startsWith('1') ? `+${typed}` : typed);
  const typedCountry = typedInfo.country ?? 'US';
  const typedTime = timeThere(typedInfo.timeZone);
  const filters = (area ? 1 : 0) + (named ? 1 : 0) + (who ? 1 : 0) + (list ? 1 : 0);
  return (
    <div className="fit">
      <PageHeader title="Dialer" sub="">
        <Pop
          label="How you call" align="start" width={380} triggerClass="btn pick pick-2 lead-in" open={modeOpen} onOpenChange={setModeOpen}
          trigger={<><span className="mode-pic" aria-hidden="true">{Array.from({ length: lines > 1 ? Math.min(lines, 5) : 1 }, (_, i) => <i key={i} />)}</span><span className="pick-text"><small>{lines > 1 ? 'Parallel dialer' : 'Power dialer'}</small><span>{lines > 1 ? `${lines} people at once` : 'One person at a time'}</span></span></>}
        >
          <div className="mode">
            <fieldset className="choices">
              <legend>How to dial your list</legend>
              <label className="choice"><input type="radio" name="dial-mode" checked={lines === 1} onChange={() => setLines(1)} /><div><b>Power dialer</b><span>One person at a time. After each call the next one starts by itself.</span></div></label>
              <label className="choice"><input type="radio" name="dial-mode" checked={lines > 1} onChange={chooseParallel} /><div><b>Parallel dialer{!allows(limits, 'parallel') && <em className="tag tag-violet"><Lock size={11} aria-hidden="true" />{plansWith('parallel')}</em>}</b><span>Several people at once. You talk to the first one who picks up, the other calls end.</span></div></label>
              {lines > 1 && (
                <div className="mode-lines" role="radiogroup" aria-label="How many people at once">
                  <span>People at once</span>
                  {[2, 3, 4, 5].filter((n) => n <= limits.lines).map((n) => <button key={n} type="button" role="radio" aria-checked={lines === n} onClick={() => setLines(n)}>{n}</button>)}
                </div>
              )}
              {lines > 1 && pickup && (
                <p className="mute m-0 num">Pickup to your line: {inSeconds(pickup.half)} for half of the calls, up to {inSeconds(pickup.most)} for 9 in 10. Last 30 days, {pickup.calls.toLocaleString()} {pickup.calls === 1 ? 'pickup' : 'pickups'}.</p>
              )}
              {lines > 1 && message && (
                <label className="choice mode-leave"><input type="checkbox" checked={leaveSelf === 'on'} onChange={(e) => setLeaveSelf(e.target.checked ? 'on' : 'off')} /><div><b>Leave my message on voicemails</b><span>By itself, after the beep. In the United States, mobile phones generally need consent first.</span></div></label>
              )}
            </fieldset>
            <div className="mode-from">
              <div className="flex items-baseline gap-3"><b>Calls go out from</b><span className="flex-1" /><Link href="/v2/numbers" className="link">Numbers</Link></div>
              {!myNumbers ? <span className="skel" style={{ height: 14, width: '70%' }} /> : myNumbers.length === 0 ? (trialFrom ? <div className="use"><div><PhoneNumber value={trialFrom} /><span className="mute">GrowthDialer trial number</span></div></div> : <p className="mute m-0">You need a phone number to call. Get one in Numbers.</p>) : myNumbers.map((n) => (
                <div key={n.id} className="use">
                  <div><PhoneNumber value={n.phone} /><span className="num mute">{resting(n) ? 'Resting today' : `${n.today} of ${n.cap} today`}</span></div>
                  <i><u style={{ width: `${Math.min(100, Math.round((n.today / Math.max(1, n.cap)) * 100))}%`, background: resting(n) ? 'var(--wait)' : undefined }} /></i>
                </div>
              ))}
              {myNumbers && myNumbers.length > 1 && <p className="mute m-0">The one closest to the person is used for each call.</p>}
            </div>
          </div>
        </Pop>
        <Pop
          label="Dial a number" focusId="dialer-number" width={340} triggerClass="btn btn-lg keep" open={oneOpen} onOpenChange={(o) => { setOneOpen(o); setDialError(null); }}
          trigger={<><Grip size={16} aria-hidden="true" /><span>Dial a number</span></>}
        >
          <form onSubmit={startCall} className="flex flex-col gap-3.5 p-[18px]">
            <label htmlFor="dialer-number" className="font-medium">Dial a number</label>
            <div className="field phone-field" style={{ minHeight: 52, paddingLeft: 6, marginTop: -8 }}>
              <Select
                label={`Country: ${countryName(typedCountry)}`} value={typedCountry} className="btn-ghost flag-pick"
                onChange={(c) => { setLead(null); setNumber(`+${getCountryCallingCode(c as CountryCode)} `); window.setTimeout(() => document.getElementById('dialer-number')?.focus(), 50); }}
                options={[...new Set([typedCountry as CountryCode, ...DIAL_COUNTRIES])].map((c) => ({ value: c, label: countryName(c), icon: <Flag code={c} width={22} />, hint: `+${getCountryCallingCode(c)}` }))}
              />
              <input id="dialer-number" type="tel" inputMode="tel" autoComplete="off" value={number} placeholder="+1 415 555 0100" onChange={(e) => { setNumber(e.target.value); setLead(null); setDialError(null); }} className="num" style={{ fontSize: 18, fontWeight: 500 }} />
              {number && <button type="button" className="copy-btn" aria-label="Clear number" title="Clear" onClick={() => { setNumber(''); setLead(null); }}><X size={16} aria-hidden="true" /></button>}
            </div>
            <div className="mute flex min-h-5 items-center gap-2">{lead?.name && sameNumber(lead.phone, typed) ? <b className="font-semibold text-[var(--ink)]">{lead.name}</b> : null}{typedInfo.place && <><MapPin size={14} aria-hidden="true" />{typedInfo.place}{typedTime && `, ${typedTime} there`}</>}</div>
            <Keypad onKey={(k) => { setNumber((v) => v + k); setLead(null); setDialError(null); }} />
            {dialError && <div role="alert" className="text-[var(--bad)]">{dialError}</div>}
            {state.line !== 'ready' && !dialError && <div className="mute">Your line is connecting. You can call in a moment.</div>}
            <button type="submit" className="btn btn-xl btn-primary" disabled={busy || live || state.line !== 'ready' || typed.length < 7}><Phone size={17} aria-hidden="true" />{busy ? 'Checking…' : 'Call'}<kbd>Enter</kbd></button>
          </form>
        </Pop>
        <button type="button" className="btn btn-lg btn-primary" onClick={startDialing} disabled={powerLoading || live || state.line !== 'ready'}>
          <PhoneCall size={16} aria-hidden="true" />{powerLoading ? 'Starting…' : state.line !== 'ready' ? 'Connecting…' : picked.size > 1 && lines > 1 ? `Call ${picked.size} selected, ${Math.min(lines, picked.size)} at a time` : picked.size > 0 ? `Call ${picked.size} selected` : lines > 1 ? `Start dialing ${lines} at once` : 'Start dialing'}
        </button>
      </PageHeader>
      <div className="bleed">
        {strip}
        {!strip && left && !live && (
          <div role="status" className="strip">
            <span>You left a list in the middle. {left.queue.length - left.next === 1 ? 'One person is' : `${(left.queue.length - left.next).toLocaleString()} people are`} still to call.</span>
            <button type="button" className="btn btn-sm btn-primary" style={{ marginLeft: 'auto' }} onClick={goOnWithLeft}>Go on</button>
            <button type="button" className="btn btn-sm" onClick={forgetLeft}>Forget it</button>
          </div>
        )}
      </div>

      {only.length > 0 && <div className="strip bleed" role="status"><span>Showing the {only.length} {only.length === 1 ? 'lead' : 'leads'} you picked in Leads.</span><button type="button" className="btn btn-sm" style={{ marginLeft: 'auto' }} onClick={() => setOnly([])}>Show everyone</button></div>}
      <div className="q-tools bleed">
        <Tabs label="Which leads" value={tab} onChange={(v) => setTab(v)} options={[
          { value: 'all', label: 'All', count: queue?.counts.all }, { value: 'callbacks', label: 'Call backs', count: queue?.counts.callbacks },
          { value: 'new', label: 'New', count: queue?.counts.new }, { value: 'tried', label: 'Tried', count: queue?.counts.tried },
        ]} />
        <div className="q-find"><SearchField id="dialer-search" label="Find a lead" value={search} onChange={setSearch} placeholder="Find a lead" /></div>
        <Pop label="Filter leads" width={280} trigger={<><ListFilter size={15} aria-hidden="true" />Filter{filters > 0 && <span className="tag tag-violet" style={{ height: 18, padding: '0 6px' }}>{filters}</span>}</>}>
          <div className="flex flex-col gap-3.5 p-4">
            <div className="formrow">Where they are
              <Select label="Where they are" value={area} onChange={setArea} className="btn-wide" options={[{ value: '', label: 'Anywhere' }, ...(queue?.areas ?? []).slice(0, 80).map((a) => ({ value: a.code, label: a.label, icon: <Flag code={a.code.slice(0, 2)} width={18} />, hint: a.count.toLocaleString() }))]} />
            </div>
            <div className="formrow">What happened before
              <Select label="What happened before" value={who} onChange={setWho} className="btn-wide" options={[{ value: '', label: 'Anything' }, { value: 'never', label: 'Never called' }, { value: 'picked', label: 'Picked up before' }, { value: 'interested', label: 'Interested' }, { value: 'tired', label: '4 or more tries, no pickup' }]} />
            </div>
            {(queue?.lists?.length ?? 0) > 1 && (
              <div className="formrow">List
                <Select label="List" value={list} onChange={setList} className="btn-wide" options={[{ value: '', label: 'Every list' }, ...(queue?.lists ?? []).slice(0, 60).map((x) => ({ value: x.name, label: listName(x.name), hint: x.count.toLocaleString() }))]} />
              </div>
            )}
            <label className="flex items-center gap-2.5"><input type="checkbox" checked={named} onChange={() => setNamed((v) => !v)} />Only people with a name</label>
            {filters > 0 && <button type="button" className="btn" onClick={() => { setArea(''); setNamed(false); setWho(''); setList(''); }}>Clear filters</button>}
          </div>
        </Pop>
        <Select label="Sort leads" value={sort} onChange={setSort} icon={<ArrowUpDown size={15} aria-hidden="true" />} className="keep-wide no-chev" options={SORTS} />
        <span className="keep-wide">
          <Menu label="Choose columns" triggerClass="btn btn-icon36" trigger={<Columns3 size={15} aria-hidden="true" />} width={200}>
            {COLUMNS.map((c) => (
              <MenuCheck key={c.id} className="mi" checked={!hidden.has(c.id)} onCheckedChange={() => toggleColumn(c.id)} closeOnClick={false}>
                {c.label}<MenuCheckMark className="tick" keepMounted={false}>✓</MenuCheckMark>
              </MenuCheck>
            ))}
            <MenuCheck className="mi mi-split" checked={rowSize === 'compact'} onCheckedChange={() => setRowSize(rowSize === 'compact' ? 'normal' : 'compact')} closeOnClick={false}>
              Compact rows<MenuCheckMark className="tick" keepMounted={false}>✓</MenuCheckMark>
            </MenuCheck>
          </Menu>
        </span>
      </div>

      <QueueTable
        data={queue} compact={rowSize === 'compact'} grouped={sort === 'company'} failed={queueFailed} retry={() => void loadQueue()} hidden={hidden} filtered={Boolean(q || area || named || who || list || only.length || tab !== 'all')}
        clear={() => { setSearch(''); setArea(''); setNamed(false); setWho(''); setList(''); setOnly([]); setTab('all'); }}
        picked={picked} toggle={togglePick} setAll={(ids) => setPicked(new Set(ids))} cursorId={rows[cursor]?.id ?? null}
        open={(l) => { const i = rows.findIndex((x) => x.id === l.id); if (i >= 0) setCursor(i); setOpenLead(l); }} call={callLead} canCall={!busy && !live && state.line === 'ready'}
      />

      <footer className="q-foot bleed">
        <span><b>{todayCalls.filter((c) => c.direction === 'outgoing').length}</b> calls {shift.night ? 'this shift' : 'today'}</span>
        <span><b>{todayCalls.filter((c) => c.direction === 'outgoing' && c.result === 'connected').length}</b> picked up</span>
        <span><b>{todayCalls.filter((c) => c.disposition === 'meeting_booked').length}</b> {todayCalls.filter((c) => c.disposition === 'meeting_booked').length === 1 ? 'meeting' : 'meetings'}</span>
      </footer>
      {drawer}
    </div>
  );
}
