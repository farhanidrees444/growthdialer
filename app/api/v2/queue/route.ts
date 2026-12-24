import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import { buildQueue, type QueueRow, type QueueTab, type QueueWho } from '@/lib/v2/queue-view';
import { readStatus, seenStatus } from '@/lib/v2/lead-status';
import { readHours } from '@/lib/v2/calling-hours';
import { phoneInfo } from '@/lib/v2/phone-info';
import { callResult, type CallRowLite, isConnected } from '@/lib/v2/call-view';

const TABS = new Set(['all', 'callbacks', 'new', 'tried']);
const SORTS: Record<string, { column: string; ascending: boolean }> = {
  newest: { column: 'created_at', ascending: false },
  oldest: { column: 'created_at', ascending: true },
  name_az: { column: 'name', ascending: true },
};
type Row = QueueRow & { title?: string | null; notes?: string | null; email?: string | null };
/** Rows are read 1,000 at a time; the queue looks at the first 10,000. */
const CHUNK = 1000;
const MAX = 10_000;
const SHOW = { due: 100, ready: 200, booked: 50, later: 50, blocked: 50 };
const WHO = new Set(['never', 'picked', 'interested', 'tired']);

/** The Dialer's queue: who to call now, who is waiting for a promised call, and who is outside calling hours. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const access = await requireWorkspaceFromRequest(request, supabase, user.id);
  if (isWorkspaceError(access)) return access;

  const params = new URL(request.url).searchParams;
  const tab = (TABS.has(params.get('tab') ?? '') ? params.get('tab') : 'all') as QueueTab;
  const sort = SORTS[params.get('sort') ?? ''] ?? SORTS.newest;
  const ids = (params.get('ids') ?? '').split(',').filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 100);

  const rows: QueueRow[] = [];
  for (let from = 0; from < MAX; from += CHUNK) {
    const { data, error } = await supabase
      .from('leads')
      .select('*')
      .eq('user_id', user.id)
      .is('deleted_at', null)
      .not('phone', 'is', null)
      .order(sort.column, { ascending: sort.ascending, nullsFirst: false })
      .order('id', { ascending: true })
      .range(from, from + CHUNK - 1);
    if (error) {
      console.error('[v2/queue] leads failed:', error.message);
      return NextResponse.json({ error: 'Could not load your leads' }, { status: 500 });
    }
    for (const r of (data ?? []) as Array<Record<string, unknown>>) {
      const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
      const name = text(r.name);
      rows.push({
        id: r.id as string, name: name && !/^unknown/i.test(name) ? name : null, company: text(r.company),
        phone: text(r.phone), status: readStatus(r), source: text(r.source),
        // Used when the calls themselves are older than what is read below.
        tries: Number(r.call_attempts) || 0, lastAt: text(r.last_called_at), callback_at: text(r.callback_at),
        title: text(r.title) ?? text(r.job_title), notes: text(r.notes), email: text(r.email),
      } as Row);
    }
    if ((data ?? []).length < CHUNK) break;
  }

  // What happened with each lead before: it decides the order, the filters and the tags.
  const history = new Map<string, { tries: number; at: string; result: string; pickedUp: boolean; talk: number; talkAt: string | null }>();
  const countOnly = params.get('only') === 'counts';
  for (let from = 0; from < MAX && !countOnly; from += CHUNK) {
    const { data: calls, error } = await supabase
      .from('calls')
      .select('id, lead_id, direction, status, disposition, answered_at, duration_seconds, from_number, to_number, created_at')
      .eq('user_id', user.id).not('lead_id', 'is', null)
      .order('created_at', { ascending: false })
      .range(from, from + CHUNK - 1);
    if (error) {
      console.error('[v2/queue] history failed:', error.message);
      return NextResponse.json({ error: 'Could not load your leads' }, { status: 500 });
    }
    for (const c of (calls ?? []) as CallRowLite[]) {
      const key = c.lead_id as string;
      const out = c.direction !== 'inbound';
      const seen = history.get(key);
      const spoke = isConnected(c), talk = spoke ? c.duration_seconds ?? 0 : 0;
      if (seen) { if (out) seen.tries += 1; if (spoke) seen.pickedUp = true; if (talk > seen.talk) { seen.talk = talk; seen.talkAt = c.created_at; } } else history.set(key, { tries: out ? 1 : 0, at: c.created_at, result: c.disposition ?? callResult(c), pickedUp: spoke, talk, talkAt: talk > 0 ? c.created_at : null });
    }
    if ((calls ?? []).length < CHUNK) break;
  }
  for (const r of rows) { const h = history.get(r.id); if (h) { r.tries = h.tries; r.lastAt = h.at; r.pickedUp = h.pickedUp; r.talk = h.talk; } }

  const queue = buildQueue(rows, {
    tab, q: (params.get('q') ?? '').slice(0, 80), area: params.get('area') ?? '', named: params.get('named') === '1',
    who: (WHO.has(params.get('who') ?? '') ? params.get('who') : '') as QueueWho, list: (params.get('list') ?? '').slice(0, 60),
    best: !SORTS[params.get('sort') ?? ''], grouped: params.get('sort') === 'company', only: ids.length ? new Set(ids) : undefined, hours: readHours(user.user_metadata),
  });
  const lead = (r: QueueRow) => {
    const h = history.get(r.id);
    return {
      id: r.id, name: r.name, company: r.company, title: (r as Row).title ?? null, notes: (r as Row).notes ?? null, email: (r as Row).email ?? null, phone: r.phone,
      status: seenStatus(r.status ?? 'new', { tries: h?.tries ?? 0, pickedUp: h?.pickedUp ?? false }), callbackAt: r.callback_at, tries: h?.tries ?? r.tries ?? 0, lastAt: h?.at ?? r.lastAt ?? null, lastResult: h?.result ?? null, pickedUp: h?.pickedUp ?? false, talk: h?.talk ?? 0, talkAt: h?.talkAt ?? null,
    };
  };

  // Home only needs to know how many people can be called, and where they are.
  if (countOnly || params.get('only') === 'next') {
    const places = new Map<string, number>();
    for (const r of queue.ready) { const place = phoneInfo(r.phone).place; if (place) places.set(place, (places.get(place) ?? 0) + 1); }
    return NextResponse.json({
      next: countOnly ? undefined : [...queue.due, ...queue.ready].slice(0, 6).map(lead),
      due: queue.due.length, ready: queue.ready.length, booked: queue.booked.length, later: queue.later.length, fresh: queue.counts.new,
      places: [...places.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([name, count]) => ({ name, count })),
    });
  }
  const shown = {
    due: queue.due.slice(0, SHOW.due), ready: queue.ready.slice(0, SHOW.ready),
    booked: queue.booked.slice(0, SHOW.booked), later: queue.later.slice(0, SHOW.later), blocked: queue.blocked.slice(0, SHOW.blocked),
  };

  return NextResponse.json({
    counts: queue.counts,
    areas: queue.areas,
    lists: queue.lists,
    groups: {
      due: { count: queue.due.length, leads: shown.due.map(lead) },
      ready: { count: queue.ready.length, leads: shown.ready.map(lead) },
      booked: { count: queue.booked.length, leads: shown.booked.map(lead) },
      later: { count: queue.later.length, leads: shown.later.map(lead) },
      blocked: { count: queue.blocked.length, leads: shown.blocked.map(lead) },
    },
  });
}
