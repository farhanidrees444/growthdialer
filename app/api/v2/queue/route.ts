import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import { buildQueue, type QueueRow, type QueueTab } from '@/lib/v2/queue-view';
import { phoneInfo } from '@/lib/v2/phone-info';
import { callResult, type CallRowLite, isConnected } from '@/lib/v2/call-view';

const TABS = new Set(['all', 'callbacks', 'new', 'tried']);
const SORTS: Record<string, { column: string; ascending: boolean }> = {
  newest: { column: 'created_at', ascending: false },
  oldest: { column: 'created_at', ascending: true },
  name_az: { column: 'name', ascending: true },
};
/** Rows are read 1,000 at a time; the queue looks at the first 10,000. */
const CHUNK = 1000;
const MAX = 10_000;
const SHOW = { due: 100, ready: 200, booked: 50, later: 50 };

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
        phone: text(r.phone), status: text(r.status), callback_at: text(r.callback_at),
        title: text(r.title) ?? text(r.job_title),
      } as QueueRow & { title: string | null });
    }
    if ((data ?? []).length < CHUNK) break;
  }

  const queue = buildQueue(rows, {
    tab, q: (params.get('q') ?? '').slice(0, 80), area: params.get('area') ?? '', named: params.get('named') === '1',
  });
  // Home only needs to know how many people can be called, and where they are.
  if (params.get('only') === 'counts') {
    const places = new Map<string, number>();
    for (const r of queue.ready) { const place = phoneInfo(r.phone).place; if (place) places.set(place, (places.get(place) ?? 0) + 1); }
    return NextResponse.json({
      due: queue.due.length, ready: queue.ready.length, booked: queue.booked.length, later: queue.later.length, fresh: queue.counts.new,
      places: [...places.entries()].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([name, count]) => ({ name, count })),
    });
  }
  const shown = {
    due: queue.due.slice(0, SHOW.due), ready: queue.ready.slice(0, SHOW.ready),
    booked: queue.booked.slice(0, SHOW.booked), later: queue.later.slice(0, SHOW.later),
  };

  // Tries and the last result, only for the rows that are sent.
  const ids = Object.values(shown).flat().map((r) => r.id);
  const history = new Map<string, { tries: number; at: string; result: string; pickedUp: boolean }>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data: calls } = await supabase
      .from('calls')
      .select('id, lead_id, direction, status, disposition, answered_at, duration_seconds, from_number, to_number, created_at')
      .eq('user_id', user.id)
      .in('lead_id', ids.slice(i, i + 100))
      .order('created_at', { ascending: false })
      .limit(1000);
    for (const c of (calls ?? []) as CallRowLite[]) {
      const key = c.lead_id as string;
      const out = c.direction !== 'inbound';
      const seen = history.get(key);
      const spoke = isConnected(c);
      if (seen) { if (out) seen.tries += 1; if (spoke) seen.pickedUp = true; } else history.set(key, { tries: out ? 1 : 0, at: c.created_at, result: c.disposition ?? callResult(c), pickedUp: spoke });
    }
  }
  const lead = (r: QueueRow) => {
    const h = history.get(r.id);
    return {
      id: r.id, name: r.name, company: r.company, title: (r as QueueRow & { title?: string | null }).title ?? null, phone: r.phone,
      status: r.status ?? 'new', callbackAt: r.callback_at, tries: h?.tries ?? 0, lastAt: h?.at ?? null, lastResult: h?.result ?? null, pickedUp: h?.pickedUp ?? false,
    };
  };

  return NextResponse.json({
    counts: queue.counts,
    areas: queue.areas,
    groups: {
      due: { count: queue.due.length, leads: shown.due.map(lead) },
      ready: { count: queue.ready.length, leads: shown.ready.map(lead) },
      booked: { count: queue.booked.length, leads: shown.booked.map(lead) },
      later: { count: queue.later.length, leads: shown.later.map(lead) },
    },
  });
}
