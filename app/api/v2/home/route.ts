import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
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

  // Missed calls and voicemail from the last 48 hours, newest first, one per caller.
  const seen = new Set<string>();
  const needsReply = rows
    .filter((row) => row.direction === 'inbound' && callResult(row) !== 'connected')
    .filter((row) => {
      const key = row.from_number ?? row.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 6)
    .map((row) => ({
      id: row.id,
      contact: contactLabel(row),
      type: callResult(row) === 'voicemail' ? 'Voicemail' : 'Missed call',
      at: row.started_at ?? row.created_at,
    }));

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

  return NextResponse.json({ timeZone, today, summary, recent, needsReply, callbacks, setup });
}
