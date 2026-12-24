import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { missingTable, sendText } from '@/lib/v2/texting';
import { textThreads, type TextRow } from '@/lib/v2/texting-rules';

export const dynamic = 'force-dynamic';
const E164 = /^\+\d{7,15}$/;
const FIELDS = 'id, direction, our_number, their_number, body, status, fail_reason, read_at, created_at';

async function signedIn(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { fail: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) } as const;
  const access = await requireWorkspaceFromRequest(request, supabase, user.id);
  if (isWorkspaceError(access)) return { fail: access } as const;
  return { supabase, userId: user.id } as const;
}

/** Text threads (one per person), or one conversation with `?with=+1…`. Opening a conversation marks it read. */
export async function GET(request: NextRequest) {
  const ctx = await signedIn(request);
  if ('fail' in ctx) return ctx.fail;
  const other = new URL(request.url).searchParams.get('with');

  if (other) {
    if (!E164.test(other)) return NextResponse.json({ error: 'That number does not look right.' }, { status: 400 });
    const { data, error } = await ctx.supabase.from('text_messages').select(FIELDS)
      .eq('user_id', ctx.userId).eq('their_number', other).order('created_at', { ascending: false }).limit(200);
    if (error) return missingTable(error.code) ? NextResponse.json({ available: false, messages: [] }) : NextResponse.json({ error: 'Could not load the conversation' }, { status: 500 });
    const rows = (data ?? []) as TextRow[];
    if (rows.some((r) => r.direction === 'incoming' && !r.read_at)) {
      await createServiceClient()?.from('text_messages').update({ read_at: new Date().toISOString() })
        .eq('user_id', ctx.userId).eq('their_number', other).eq('direction', 'incoming').is('read_at', null);
    }
    const { data: stopped } = await ctx.supabase.from('text_opt_outs').select('phone').eq('user_id', ctx.userId).eq('phone', other).maybeSingle();
    return NextResponse.json({ available: true, messages: rows.reverse(), optedOut: Boolean(stopped) });
  }

  const since = new Date(Date.now() - 90 * 86_400_000).toISOString();
  const { data, error } = await ctx.supabase.from('text_messages').select(FIELDS)
    .eq('user_id', ctx.userId).gte('created_at', since).order('created_at', { ascending: false }).limit(2000);
  if (error) {
    if (missingTable(error.code)) return NextResponse.json({ available: false, threads: [], unread: 0 });
    console.error('[v2/texts] load failed:', error.message);
    return NextResponse.json({ error: 'Could not load your texts' }, { status: 500 });
  }
  const threads = textThreads((data ?? []) as TextRow[]);
  // Names come from the leads, so an old lead is never just a number.
  const names = new Map<string, string>();
  for (let i = 0; i < threads.length; i += 200) {
    const { data: leads } = await ctx.supabase.from('leads').select('phone, name').eq('user_id', ctx.userId).is('deleted_at', null).in('phone', threads.slice(i, i + 200).map((t) => t.number));
    for (const l of leads ?? []) { const name = (l.name as string | null)?.trim(); if (name && !/^unknown/i.test(name)) names.set(l.phone as string, name); }
  }
  return NextResponse.json({ available: true, threads: threads.map((t) => ({ ...t, name: names.get(t.number) ?? null })), unread: threads.reduce((n, t) => n + t.unread, 0) });
}

/** Send one text. */
export async function POST(request: NextRequest) {
  const ctx = await signedIn(request);
  if ('fail' in ctx) return ctx.fail;
  const limited = await enforceRateLimit(request, 'smsSend', ctx.userId);
  if (limited) return limited;

  const raw = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const to = typeof raw?.to === 'string' ? raw.to.trim() : '';
  const body = typeof raw?.body === 'string' ? raw.body : '';
  const from = typeof raw?.from === 'string' && E164.test(raw.from) ? raw.from : null;
  if (!E164.test(to)) return NextResponse.json({ error: 'That number does not look right.' }, { status: 400 });

  const service = createServiceClient();
  if (!service) return NextResponse.json({ error: 'Texting is not switched on yet.' }, { status: 503 });
  const result = await sendText(service, ctx.userId, { to, body, from });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true, id: result.id, from: result.from, body: result.body });
}
