import { trialCallerNumber } from '@/lib/v2/trial-number';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { summaryText } from '@/lib/v2/ai-text';
import { newestFirst, tasksFrom, type BellEvent } from '@/lib/v2/bell';
import { callResult, contactLabel, mergeLegs, type CallRowLite } from '@/lib/v2/call-view';
import { setupSteps } from '@/lib/v2/home-view';
import { localReader } from '@/lib/v2/local-reader';
import { openTalks } from '@/lib/v2/open-talks';
import { deskName, deskWords, isDeskMessage, saidSomething } from '@/lib/v2/receptionist';
import { peopleOf, teamOf } from '@/lib/v2/team-server';
import { waitingCallers } from '@/lib/v2/waiting-callers';

const KEEP = 25;
type Row = CallRowLite & { transcript: string | null; ai_summary: unknown };

/** The bell: what happened in the last week, and what is still to do. Any part that fails is left out, so the rest still shows. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const now = new Date(), week = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  const local = localReader(new URL(request.url).searchParams.get('tz'));
  const today = local(now.toISOString()).day;
  const count = (table: 'purchased_numbers' | 'leads' | 'calls') => supabase.from(table).select('id', { count: 'exact', head: true }).eq('user_id', user.id);

  const [incoming, made, texts, promised, waiting, team, handed, numbers, leads, called] = await Promise.all([
    supabase.from('calls').select('id, direction, status, disposition, answered_at, duration_seconds, from_number, to_number, created_at, started_at, transcript, ai_summary, leads:lead_id (name, company)')
      .eq('user_id', user.id).eq('direction', 'inbound').gte('created_at', week).order('created_at', { ascending: false }).limit(80),
    supabase.from('calls').select('id, direction, status, disposition, answered_at, duration_seconds, from_number, to_number, created_at, started_at, leads:lead_id (name, company)')
      .eq('user_id', user.id).neq('direction', 'inbound').gte('created_at', new Date(now.getTime() - 3 * 86_400_000).toISOString()).order('created_at', { ascending: false }).limit(1000),
    supabase.from('text_messages').select('id, their_number, body, read_at, created_at').eq('user_id', user.id).eq('direction', 'incoming').gte('created_at', week).order('created_at', { ascending: false }).limit(60),
    supabase.from('leads').select('id, name, phone, callback_at').eq('user_id', user.id).eq('status', 'callback').is('deleted_at', null).not('callback_at', 'is', null).lte('callback_at', new Date(now.getTime() + 86_400_000).toISOString()).order('callback_at', { ascending: true }).limit(20),
    waitingCallers(supabase, user.id),
    teamOf(supabase, user.id),
    supabase.from('activities').select('id, metadata, created_at').eq('user_id', user.id).eq('type', 'import').gte('created_at', week).order('created_at', { ascending: false }).limit(10),
    count('purchased_numbers').neq('status', 'released'), count('leads').is('deleted_at', null), count('calls').neq('direction', 'inbound'),
  ]);
  if (incoming.error) {
    console.error('[v2/notifications] calls failed:', incoming.error.message);
    return NextResponse.json({ error: 'Could not load your notifications' }, { status: 500 });
  }
  for (const [name, part] of Object.entries({ made, texts, promised, handed })) if (part.error) console.warn(`[v2/notifications] ${name} skipped:`, part.error.message);

  const calls = mergeLegs((incoming.data ?? []) as unknown as Row[]);
  const desk = new Map(calls.filter((c) => isDeskMessage(c.transcript)).map((c) => { const said = summaryText(c.ai_summary); return [c.id, { name: deskName(said), note: saidSomething(said) ? deskWords(said) ?? null : null }]; }));
  const label = (id: string, contact: string) => (contact === 'Hidden number' ? desk.get(id)?.name : null) ?? contact;

  // Who wrote, by name when they are a lead.
  const wrote = [...new Set((texts.data ?? []).map((t) => t.their_number as string))];
  const { data: named } = wrote.length ? await supabase.from('leads').select('phone, name').eq('user_id', user.id).is('deleted_at', null).in('phone', wrote) : { data: [] };
  const nameOf = new Map((named ?? []).filter((l) => l.name && !/^unknown\b/i.test(l.name as string)).map((l) => [l.phone as string, l.name as string]));

  const events: BellEvent[] = [];
  for (const c of calls) {
    const result = callResult(c), message = desk.get(c.id);
    if (!message && result === 'connected') continue;
    events.push({ key: `c${c.id}`, id: c.id, kind: message ? 'message' : result === 'voicemail' ? 'voicemail' : 'missed', who: label(c.id, contactLabel(c)), note: message?.note ?? null, at: c.started_at ?? c.created_at, number: c.from_number });
  }
  for (const t of texts.data ?? []) events.push({ key: `t${t.id}`, id: t.their_number as string, kind: 'text', who: nameOf.get(t.their_number as string) ?? (t.their_number as string), note: t.body as string, at: t.created_at as string, number: t.their_number as string });
  for (const a of handed.data ?? []) {
    const m = (a.metadata ?? {}) as { given?: number; by?: string; undone?: boolean };
    if (m.given && !m.undone) events.push({ key: `a${a.id}`, id: a.id as string, kind: 'leads', who: m.by ?? 'Your team', note: `${Number(m.given).toLocaleString('en-US')} ${m.given === 1 ? 'lead' : 'leads'} to call`, at: a.created_at as string, number: null });
  }
  if (team.role !== 'rep') {
    for (const p of await peopleOf(team.ownerId)) if (p.status === 'active' && p.userId !== user.id && p.joinedAt && new Date(p.joinedAt) > new Date(week)) events.push({ key: `p${p.id}`, id: p.userId!, kind: 'joined', who: p.name, note: null, at: p.joinedAt, number: null });
  }

  const unread = new Map<string, { number: string; name: string | null; body: string; at: string }>();
  for (const t of texts.data ?? []) if (!t.read_at && !unread.has(t.their_number as string)) unread.set(t.their_number as string, { number: t.their_number as string, name: nameOf.get(t.their_number as string) ?? null, body: t.body as string, at: t.created_at as string });
  const tasks = tasksFrom({
    setup: setupSteps({ hasNumber: (numbers.count ?? 1) > 0 || Boolean(await trialCallerNumber(supabase, user.id)), hasLeads: (leads.count ?? 1) > 0, hasCalled: (called.count ?? 1) > 0 }).steps,
    callbacks: (promised.data ?? []).filter((l) => local(l.callback_at as string).day <= today).map((l) => ({ id: l.id as string, name: (l.name && !/^unknown\b/i.test(l.name as string) ? (l.name as string) : (l.phone as string | null)) ?? 'A lead', number: l.phone as string | null, due: l.callback_at as string })),
    callers: 'error' in waiting ? [] : waiting.list.map((t) => ({ id: t.latest.id, contact: label(t.latest.id, t.latest.contact), via: desk.has(t.latest.id) ? 'message' as const : t.latest.result === 'voicemail' ? 'voicemail' as const : 'missed' as const, note: desk.get(t.latest.id)?.note ?? null, number: t.latest.contact === 'Hidden number' ? null : t.latest.number, at: t.latest.at })),
    texts: [...unread.values()],
    results: openTalks(mergeLegs((made.data ?? []) as unknown as CallRowLite[]), now),
  }, now);
  return NextResponse.json({ events: newestFirst(events).slice(0, KEEP), tasks: tasks.slice(0, 40) });
}
