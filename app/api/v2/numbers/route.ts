import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { DAILY_CALLER_ID_CAP, utcDayStartIso } from '@/lib/dialer/caller-id-caps';
import { callResult, mergeLegs, type CallRowLite } from '@/lib/v2/call-view';
import type { InsightCall } from '@/lib/v2/insights';
import { localReader } from '@/lib/v2/local-reader';
import { careOf, localLift, reachOf, usageOf } from '@/lib/v2/number-care';

/** The Numbers page: each number with its month and how it is doing, and where the leads are. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const now = new Date(), since = new Date(now.getTime() - 31 * 86_400_000).toISOString();
  const toLocal = localReader(new URL(request.url).searchParams.get('tz'));

  const readCalls = async () => {
    const rows: CallRowLite[] = [];
    for (let from = 0; from < 10_000; from += 1000) {
      const { data, error } = await supabase.from('calls').select('id, direction, status, disposition, answered_at, duration_seconds, from_number, to_number, created_at, started_at')
        .eq('user_id', user.id).gte('created_at', since).order('created_at', { ascending: false }).range(from, from + 999);
      if (error) throw new Error(error.message);
      rows.push(...((data ?? []) as CallRowLite[]));
      if ((data ?? []).length < 1000) break;
    }
    return mergeLegs(rows);
  };
  const readLeads = async () => {
    const phones: Array<string | null> = [];
    for (let from = 0; from < 20_000; from += 1000) {
      const { data, error } = await supabase.from('leads').select('phone').eq('user_id', user.id).is('deleted_at', null).not('dnc', 'is', true).order('id').range(from, from + 999);
      if (error) { console.warn('[v2/numbers] leads skipped:', error.message); break; }
      phones.push(...(data ?? []).map((l) => l.phone as string | null));
      if ((data ?? []).length < 1000) break;
    }
    return phones;
  };
  try {
    const [{ data: owned, error }, rows, leads] = await Promise.all([
      supabase.from('purchased_numbers').select('id, phone_number, label, is_default, purchased_at, spam_status').eq('user_id', user.id).neq('status', 'released').order('is_default', { ascending: false }).order('purchased_at', { ascending: true }),
      readCalls(), readLeads(),
    ]);
    if (error) throw new Error(error.message);
    const phones = (owned ?? []).map((n) => n.phone_number as string);
    const calls = rows.map((r): InsightCall => ({ direction: r.direction === 'inbound' ? 'incoming' : 'outgoing', result: callResult(r), disposition: r.disposition, seconds: r.duration_seconds ?? 0, at: r.started_at ?? r.created_at, from: r.from_number, to: r.to_number }));
    // The daily limit is counted the way the dialer counts it.
    const start = utcDayStartIso();
    const today = new Map<string, number>();
    for (const c of calls) if (c.direction === 'outgoing' && c.from && c.at >= start) today.set(c.from, (today.get(c.from) ?? 0) + 1);
    const use = new Map(usageOf(phones, calls, toLocal, now).map((u) => [u.phone, u]));
    return NextResponse.json({
      cap: DAILY_CALLER_ID_CAP,
      numbers: (owned ?? []).map((n) => {
        const u = use.get(n.phone_number as string)!, made = today.get(n.phone_number as string) ?? 0;
        return {
          id: n.id, phone: n.phone_number, label: (n.label as string | null)?.trim() || null, main: Boolean(n.is_default), since: n.purchased_at, today: made, use: u,
          care: careOf(u, { today: made, cap: DAILY_CALLER_ID_CAP, reported: n.spam_status === 'flagged' || n.spam_status === 'blocked', since: n.purchased_at as string | null }, now),
        };
      }),
      reach: reachOf(leads, phones, calls).slice(0, 40), lift: localLift(calls),
    });
  } catch (e) {
    console.error('[v2/numbers] failed:', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'Could not load your numbers' }, { status: 500 });
  }
}
