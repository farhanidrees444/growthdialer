import { NextRequest, NextResponse } from 'next/server';
import { isDeskMessage } from '@/lib/v2/receptionist';
import { summaryText } from '@/lib/v2/ai-text';
import { createClient } from '@/lib/supabase/server';
import { waitingCallers } from '@/lib/v2/waiting-callers';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import {
  callResult, contactLabel, localDayHour, summarizeDay, type CallRowLite,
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
  const since = new Date(now.getTime() - 48 * 3600_000).toISOString();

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

  const rows = (callRows ?? []) as unknown as CallRowLite[];
  const summary = summarizeDay(rows, timeZone, today);

  const recent = rows.slice(0, 8).map((row) => ({
    id: row.id,
    contact: contactLabel(row),
    company: row.leads?.company ?? null,
    direction: row.direction === 'inbound' ? 'Incoming' : 'Outgoing',
    result: callResult(row),
    disposition: row.disposition,
    seconds: row.duration_seconds ?? 0,
    at: row.started_at ?? row.created_at,
  }));

  // The same callers as in the Inbox and its badge. Home still works without them.
  const waiters = await waitingCallers(supabase, user.id);
  if ('error' in waiters) console.warn('[v2/home] waiting callers skipped:', waiters.error);
  const waitingList = 'error' in waiters ? [] : waiters.list;
  const firstWaiting = waitingList.slice(0, 8);
  // Messages the receptionist took say what the caller wanted, so Home can show it.
  const { data: texts } = firstWaiting.length
    ? await supabase.from('calls').select('id, transcript, ai_summary').in('id', [...firstWaiting.map((t) => t.latest.id), ...recent.map((r) => r.id)])
    : recent.length ? await supabase.from('calls').select('id, transcript, ai_summary').in('id', recent.map((r) => r.id)) : { data: [] };
  const taken = new Map((texts ?? []).filter((r) => isDeskMessage(r.transcript as string | null)).map((r) => [r.id as string, summaryText(r.ai_summary)]));
  const needsReply = firstWaiting.map((t) => ({
    id: t.latest.id,
    contact: t.latest.contact,
    type: taken.has(t.latest.id) ? 'Message' : t.latest.result === 'voicemail' ? 'Voicemail' : 'Missed call',
    note: taken.get(t.latest.id) ?? null,
    number: t.latest.contact !== 'Hidden number' ? t.latest.number : null,
    at: t.latest.at,
  }));
  const latest = recent.map((r) => ({ ...r, message: taken.has(r.id) }));

  // Callbacks due up to the end of today. A missing column must not break Home.
  const endOfWindow = new Date(now.getTime() + 24 * 3600_000).toISOString();
  const { data: callbackRows, error: callbackErr } = await supabase
    .from('leads')
    .select('id, name, company, phone, callback_at')
    .eq('user_id', user.id)
    .not('callback_at', 'is', null)
    .lte('callback_at', endOfWindow)
    .order('callback_at', { ascending: true })
    .limit(20);
  if (callbackErr) console.warn('[v2/home] callbacks query skipped:', callbackErr.message);

  const callbacks = (callbackRows ?? [])
    .filter((lead) => localDayHour(lead.callback_at as string, timeZone).day <= today)
    .slice(0, 6)
    .map((lead) => ({
      id: lead.id as string,
      name: (lead.name as string | null)?.trim() || (lead.phone as string | null) || 'Lead',
      company: (lead.company as string | null) ?? null,
      due: lead.callback_at as string,
    }));

  // What a new account still has to do before it can call.
  const [numbers, leadCount, firstCall] = await Promise.all([
    supabase.from('purchased_numbers').select('id', { count: 'exact', head: true }).eq('user_id', user.id).neq('status', 'released'),
    supabase.from('leads').select('id', { count: 'exact', head: true }).eq('user_id', user.id).is('deleted_at', null),
    supabase.from('calls').select('id', { count: 'exact', head: true }).eq('user_id', user.id).neq('direction', 'inbound'),
  ]);
  const setup = { hasNumber: (numbers.count ?? 0) > 0, hasLeads: (leadCount.count ?? 0) > 0, hasCalled: (firstCall.count ?? 0) > 0 };

  return NextResponse.json({ timeZone, today, summary, recent: latest, needsReply, waiting: waitingList.length, callbacks, setup, leads: leadCount.count ?? 0 });
}
