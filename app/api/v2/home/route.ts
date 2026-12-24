import { midnightOf, workDay, type WorkDay } from '@/lib/v2/work-day';
import { trialCallerNumber } from '@/lib/v2/trial-number';
import { NextRequest, NextResponse } from 'next/server';
import { deskName, isDeskMessage } from '@/lib/v2/receptionist';
import type { DayCall } from '@/lib/v2/day-line';
import { openTalks } from '@/lib/v2/open-talks';
import { summaryText } from '@/lib/v2/ai-text';
import { createClient } from '@/lib/supabase/server';
import { waitingCallers } from '@/lib/v2/waiting-callers';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import {
  callResult, contactLabel, localDayHour, mergeLegs, type CallRowLite,
} from '@/lib/v2/call-view';

function safeTimeZone(tz: string | null): string {
  if (!tz) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

/** Home page data: every number comes from the same call rows. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const access = await requireWorkspaceFromRequest(request, supabase, user.id);
  if (isWorkspaceError(access)) return access;

  const timeZone = safeTimeZone(new URL(request.url).searchParams.get('tz'));
  const now = new Date();
  const today = localDayHour(now.toISOString(), timeZone).day;
  const since = new Date(now.getTime() - 7 * 86_400_000).toISOString();

  const { data: callRows, error } = await supabase
    .from('calls')
    .select(`id, direction, status, disposition, answered_at, duration_seconds,
      from_number, to_number, created_at, started_at, lead_id,
      leads:lead_id (name, company)`)
    .eq('user_id', user.id)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(1000);

  if (error) {
    console.error('[v2/home] calls query failed:', error.message);
    return NextResponse.json({ error: 'Could not load your calls' }, { status: 500 });
  }

  const rows = mergeLegs((callRows ?? []) as unknown as CallRowLite[]);
  // Due today, or in the next hours of a night shift.
  const dueNow = (at: string) => localDayHour(at, timeZone).day <= today || Date.parse(at) - now.getTime() < 6 * 3600_000;

  // The same callers as in the Inbox and its badge. Home still works without them.
  const waiters = await waitingCallers(supabase, user.id);
  if ('error' in waiters) console.warn('[v2/home] waiting callers skipped:', waiters.error);
  const waitingList = 'error' in waiters ? [] : waiters.list;
  const firstWaiting = waitingList.slice(0, 8);
  // The day to draw: today, or the last day with calls when today has none yet.
  // A night of work is one day: midnight does not cut it in two.
  const timeOf = (row: CallRowLite) => Date.parse(row.started_at ?? row.created_at);
  const made = rows.filter((row) => row.direction !== 'inbound').map(timeOf);
  const shift = workDay(made, now.getTime(), midnightOf(now.getTime(), timeZone));
  const inside = (d: WorkDay) => rows.filter((row) => timeOf(row) >= d.from && timeOf(row) <= d.to);
  const isToday = inside(shift).length > 0;
  const latest = rows.length ? Math.max(...rows.map(timeOf)) : 0;
  const drawnDay = isToday ? shift : workDay(made, latest, midnightOf(latest, timeZone));
  const drawnRows = rows.length ? inside(drawnDay).slice(0, 400) : [];
  const drawn = drawnRows.length ? localDayHour(new Date(drawnDay.from).toISOString(), timeZone).day : null;
  // Messages the receptionist took say what the caller wanted, so Home can show it.
  const ask = [...new Set([...firstWaiting.map((t) => t.latest.id), ...drawnRows.filter((row) => row.direction === 'inbound').map((row) => row.id)])].slice(0, 200);
  const { data: texts } = ask.length ? await supabase.from('calls').select('id, transcript, ai_summary').in('id', ask) : { data: [] };
  const taken = new Map((texts ?? []).filter((r) => isDeskMessage(r.transcript as string | null)).map((r) => [r.id as string, summaryText(r.ai_summary)]));
  const needsReply = firstWaiting.map((t) => ({
    id: t.latest.id,
    contact: (t.latest.contact === 'Hidden number' ? deskName(taken.get(t.latest.id)) : null) ?? t.latest.contact,
    type: taken.has(t.latest.id) ? 'Message' : t.latest.result === 'voicemail' ? 'Voicemail' : 'Missed call',
    note: taken.get(t.latest.id) ?? null,
    number: t.latest.contact !== 'Hidden number' ? t.latest.number : null,
    at: t.latest.at,
  }));

  const GOOD = new Set(['interested', 'callback', 'meeting_booked']);
  const calls: DayCall[] = drawnRows.map((row) => {
    const result = callResult(row), desk = taken.has(row.id), good = GOOD.has(row.disposition ?? '');
    const contact = contactLabel(row);
    return {
      id: row.id, at: row.started_at ?? row.created_at, direction: row.direction === 'inbound' ? 'incoming' : 'outgoing',
      who: (contact === 'Hidden number' && desk ? deskName(taken.get(row.id)) : null) ?? contact,
      seconds: result === 'connected' || result === 'voicemail' ? row.duration_seconds ?? 0 : 0,
      kind: good ? 'good' : result === 'connected' ? 'talked' : desk || result === 'voicemail' ? 'message' : 'none',
      label: desk ? 'message_taken' : row.disposition && row.disposition !== 'missed' ? row.disposition : row.direction === 'inbound' && result === 'voicemail' ? 'got_voicemail' : result,
    };
  });

  const open = openTalks(rows, now);

  // Callbacks due up to the end of today. A missing column must not break Home.
  const endOfWindow = new Date(now.getTime() + 24 * 3600_000).toISOString();
  const { data: callbackRows, error: callbackErr } = await supabase
    .from('leads')
    .select('id, name, company, phone, callback_at')
    .eq('user_id', user.id)
    .eq('status', 'callback').is('deleted_at', null)
    .not('callback_at', 'is', null)
    .lte('callback_at', endOfWindow)
    .order('callback_at', { ascending: true })
    .limit(20);
  if (callbackErr) console.warn('[v2/home] callbacks query skipped:', callbackErr.message);

  const callbacks = (callbackRows ?? [])
    .filter((lead) => dueNow(lead.callback_at as string))
    .slice(0, 6)
    .map((lead) => ({
      id: lead.id as string,
      name: (lead.name as string | null)?.trim() || (lead.phone as string | null) || 'Lead',
      company: (lead.company as string | null) ?? null,
      due: lead.callback_at as string,
    }));

  // Meetings of today, until an hour after they began. A lead that said no is left out.
  const { data: meetingRows, error: meetingErr } = await supabase
    .from('leads').select('id, name, company, phone, meeting_at').eq('user_id', user.id).is('deleted_at', null)
    .not('status', 'in', '(not_interested,do_not_call,wrong_number)')
    .gte('meeting_at', new Date(now.getTime() - 3600_000).toISOString()).lte('meeting_at', endOfWindow)
    .order('meeting_at', { ascending: true }).limit(20);
  if (meetingErr) console.warn('[v2/home] meetings query skipped:', meetingErr.message);
  const meetings = (meetingRows ?? []).filter((lead) => dueNow(lead.meeting_at as string))
    .map((lead) => ({ id: lead.id as string, name: (lead.name as string | null)?.trim() || (lead.phone as string | null) || 'Lead', company: (lead.company as string | null) ?? null, due: lead.meeting_at as string }));

  // What a new account still has to do before it can call.
  const [numbers, leadCount, firstCall] = await Promise.all([
    supabase.from('purchased_numbers').select('id', { count: 'exact', head: true }).eq('user_id', user.id).neq('status', 'released'),
    supabase.from('leads').select('id', { count: 'exact', head: true }).eq('user_id', user.id).is('deleted_at', null),
    supabase.from('calls').select('id', { count: 'exact', head: true }).eq('user_id', user.id).neq('direction', 'inbound'),
  ]);
  const setup = { hasNumber: (numbers.count ?? 0) > 0 || Boolean(await trialCallerNumber(supabase, user.id)), hasLeads: (leadCount.count ?? 0) > 0, hasCalled: (firstCall.count ?? 0) > 0 };

  return NextResponse.json({ timeZone, today, day: drawn ? { date: drawn, isToday, night: drawnDay.night, calls } : null, open: open.slice(0, 5), openCount: open.length, needsReply, waiting: waitingList.length, callbacks, meetings, setup, leads: leadCount.count ?? 0 });
}
