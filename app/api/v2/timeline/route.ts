import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import { summaryText } from '@/lib/v2/ai-text';
import { MIN_RECORDING_SECONDS, callResult, mergeLegs, type CallRowLite } from '@/lib/v2/call-view';
import { planOf } from '@/lib/v2/plan-server';
import { isDeskMessage } from '@/lib/v2/receptionist';
import type { TimelineItem } from '@/lib/v2/timeline';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const E164 = /^\+\d{7,15}$/;
const MAX_NOTE = 2000;
interface Row extends CallRowLite { notes: string | null; transcript: string | null; ai_summary: unknown; recording_url: string | null; recording_supabase_path: string | null }

async function signedIn(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { fail: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) } as const;
  const access = await requireWorkspaceFromRequest(request, supabase, user.id);
  if (isWorkspaceError(access)) return { fail: access } as const;
  return { supabase, userId: user.id } as const;
}

/** Everything that happened with one person, found by their lead or their number. */
export async function GET(request: NextRequest) {
  const ctx = await signedIn(request);
  if ('fail' in ctx) return ctx.fail;
  const params = new URL(request.url).searchParams;
  const askedLead = UUID.test(params.get('lead') ?? '') ? params.get('lead')! : null;
  const askedNumber = E164.test(params.get('number') ?? '') ? params.get('number')! : null;
  if (!askedLead && !askedNumber) return NextResponse.json({ error: 'Nobody was named.' }, { status: 400 });

  let find = ctx.supabase.from('leads').select('id, name, phone, source, created_at, callback_at, meeting_at, status').eq('user_id', ctx.userId).is('deleted_at', null).limit(1);
  find = askedLead ? find.eq('id', askedLead) : find.eq('phone', askedNumber!);
  const { data: lead } = await find.maybeSingle();
  const phone = askedNumber ?? (E164.test(lead?.phone ?? '') ? (lead!.phone as string) : null);

  const mine = [lead ? `lead_id.eq.${lead.id}` : '', phone ? `from_number.eq."${phone}"` : '', phone ? `to_number.eq."${phone}"` : ''].filter(Boolean).join(',');
  const [calls, texts, log, plan] = await Promise.all([
    mine ? ctx.supabase.from('calls').select(`id, direction, status, disposition, answered_at, duration_seconds, from_number, to_number, created_at, started_at, lead_id,
        notes, transcript, ai_summary, recording_url, recording_supabase_path`).eq('user_id', ctx.userId).or(mine).order('created_at', { ascending: false }).limit(300) : null,
    phone ? ctx.supabase.from('text_messages').select('id, direction, body, status, created_at').eq('user_id', ctx.userId).eq('their_number', phone).order('created_at', { ascending: false }).limit(200) : null,
    lead ? ctx.supabase.from('activities').select('id, type, description, metadata, created_at').eq('user_id', ctx.userId).eq('lead_id', lead.id).in('type', ['note', 'status_change']).order('created_at', { ascending: false }).limit(200) : null,
    planOf(ctx.supabase, ctx.userId),
  ]);
  if (calls?.error) {
    console.error('[v2/timeline] calls failed:', calls.error.message);
    return NextResponse.json({ error: 'Could not load the history' }, { status: 500 });
  }
  // Texts and notes add to the calls; without them the history still opens.
  if (texts?.error) console.warn('[v2/timeline] texts skipped:', texts.error.message);
  if (log?.error) console.warn('[v2/timeline] notes skipped:', log.error.message);

  const items: TimelineItem[] = mergeLegs((calls?.data ?? []) as unknown as Row[]).map((row): TimelineItem => {
    const result = callResult(row), seconds = result === 'connected' || result === 'voicemail' ? row.duration_seconds ?? 0 : 0;
    const at = row.started_at ?? row.created_at;
    if (isDeskMessage(row.transcript)) return { kind: 'message', id: row.id, at, summary: summaryText(row.ai_summary) };
    return {
      kind: 'call', id: row.id, at, direction: row.direction === 'inbound' ? 'incoming' : 'outgoing', result, seconds,
      outcome: row.disposition && !['missed', 'no_answer', 'forwarded', 'busy', 'failed'].includes(row.disposition) ? row.disposition : null,
      notes: row.notes, summary: plan.limits.transcripts ? summaryText(row.ai_summary) : null,
      recorded: Boolean(row.recording_url || row.recording_supabase_path) && (result === 'voicemail' || seconds > MIN_RECORDING_SECONDS),
    };
  });
  for (const t of texts?.data ?? []) items.push({ kind: 'text', id: t.id as string, at: t.created_at as string, direction: t.direction === 'outgoing' ? 'outgoing' : 'incoming', body: String(t.body ?? ''), failed: t.status === 'failed' });
  for (const a of log?.data ?? []) {
    const meta = (a.metadata ?? {}) as Record<string, unknown>;
    if (meta.removed === true) continue;
    if (a.type === 'note') items.push({ kind: 'note', id: a.id as string, at: a.created_at as string, body: String(a.description ?? '') });
    else if (typeof meta.to === 'string') items.push({ kind: 'status', id: a.id as string, at: a.created_at as string, to: meta.to });
  }
  if (lead?.created_at) items.push({ kind: 'added', id: `added-${lead.id}`, at: lead.created_at as string, list: (lead.source as string | null) ?? null });
  return NextResponse.json({ leadId: lead?.id ?? null, callbackAt: lead?.status === 'callback' ? lead.callback_at ?? null : null, meetingAt: lead && !['not_interested', 'do_not_call', 'wrong_number'].includes(lead.status ?? '') ? lead.meeting_at ?? null : null, name: lead?.name ?? null, items });
}

/** Write a note on a lead. */
export async function POST(request: NextRequest) {
  const ctx = await signedIn(request);
  if ('fail' in ctx) return ctx.fail;
  const body = (await request.json().catch(() => null)) as { lead?: unknown; text?: unknown } | null;
  const id = typeof body?.lead === 'string' && UUID.test(body.lead) ? body.lead : '';
  const text = typeof body?.text === 'string' ? body.text.trim().slice(0, MAX_NOTE) : '';
  if (!text) return NextResponse.json({ error: 'Write something first.' }, { status: 400 });
  const { data: lead } = id ? await ctx.supabase.from('leads').select('id').eq('id', id).eq('user_id', ctx.userId).is('deleted_at', null).maybeSingle() : { data: null };
  if (!lead) return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
  const { error } = await ctx.supabase.from('activities').insert({ user_id: ctx.userId, type: 'note', lead_id: id, description: text, metadata: {} });
  if (error) {
    console.error('[v2/timeline] note failed:', error.message);
    return NextResponse.json({ error: 'We could not save this note. Try again.' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

/** Take a note away, or bring it back. It is hidden, not erased, so Undo works. */
export async function PATCH(request: NextRequest) {
  const ctx = await signedIn(request);
  if ('fail' in ctx) return ctx.fail;
  const body = (await request.json().catch(() => null)) as { note?: unknown; removed?: unknown } | null;
  const id = typeof body?.note === 'string' && UUID.test(body.note) ? body.note : '';
  if (!id) return NextResponse.json({ error: 'Note not found' }, { status: 404 });
  const { data, error } = await ctx.supabase.from('activities').update({ metadata: { removed: body?.removed === true } })
    .eq('id', id).eq('user_id', ctx.userId).eq('type', 'note').select('id').maybeSingle();
  if (error || !data) {
    if (error) console.error('[v2/timeline] note change failed:', error.message);
    return NextResponse.json({ error: 'We could not change this note. Try again.' }, { status: error ? 500 : 404 });
  }
  return NextResponse.json({ ok: true });
}
