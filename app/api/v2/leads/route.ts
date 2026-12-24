import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import { toE164 } from '@/lib/phone';
import { readStatus, seenStatus, storeStatus } from '@/lib/v2/lead-status';
import { callResult, type CallRowLite } from '@/lib/v2/call-view';

const PAGE = 50;

const SORTS: Record<string, { column: string; ascending: boolean }> = {
  newest: { column: 'created_at', ascending: false },
  oldest: { column: 'created_at', ascending: true },
  name_az: { column: 'name', ascending: true },
  name_za: { column: 'name', ascending: false },
  company_az: { column: 'company', ascending: true },
};

/** One filter choice can cover several stored values (older rows used other words). */
const STATUS_FILTER: Record<string, string[]> = {
  new: ['new', 'queued'],
  tried: ['new', 'queued'],
  contacted: ['contacted', 'connected'],
  interested: ['contacted', 'connected'],
  callback: ['callback'],
  meeting_booked: ['meeting_booked'],
  not_interested: ['not_interested'],
  dnc: ['dnc', 'do_not_call'],
  wrong_number: ['wrong_number'],
  invalid_phone: ['invalid_phone'],
};
const EDIT_STATUSES = ['new', 'contacted', 'interested', 'callback', 'meeting_booked', 'not_interested', 'do_not_call'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function signedIn(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { fail: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) } as const;
  const access = await requireWorkspaceFromRequest(request, supabase, user.id);
  if (isWorkspaceError(access)) return { fail: access } as const;
  return { supabase, userId: user.id } as const;
}

/** A status set by hand shows in the person's history. Not being able to write it down never stops the change itself. */
async function remember(supabase: Awaited<ReturnType<typeof createClient>>, userId: string, ids: string[], to: string) {
  if (ids.length === 0) return;
  const { error } = await supabase.from('activities').insert(ids.map((lead_id) => ({ user_id: userId, type: 'status_change', lead_id, description: `Status set to ${to}`, metadata: { to } })));
  if (error) console.warn('[v2/leads] history skipped:', error.message);
}

/** Edit one lead: name, company, job title, phone, status. */
export async function PATCH(request: NextRequest) {
  const ctx = await signedIn(request);
  if ('fail' in ctx) return ctx.fail;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const id = typeof body?.id === 'string' ? body.id : '';
  if (!UUID.test(id)) return NextResponse.json({ error: 'Lead not found' }, { status: 404 });

  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);
  const updates: Record<string, unknown> = {};
  const name = text(body?.name, 120);
  if (name !== undefined) {
    const [first, ...rest] = name.split(/\s+/);
    updates.name = name || null;
    updates.first_name = first || null;
    updates.last_name = rest.join(' ') || null;
  }
  const company = text(body?.company, 120);
  if (company !== undefined) updates.company = company || null;
  const title = text(body?.title, 120);
  if (title !== undefined) updates.title = title || null;
  const email = text(body?.email, 200);
  if (email !== undefined) updates.email = email || null;
  const notes = text(body?.notes, 5000);
  if (notes !== undefined) updates.notes = notes || null;
  const phone = text(body?.phone, 40);
  if (phone !== undefined) {
    const e164 = toE164(phone);
    if (!e164) return NextResponse.json({ error: 'Enter the phone number with its country code, for example +1 415 555 0100.' }, { status: 400 });
    updates.phone = e164;
  }
  if (typeof body?.status === 'string') {
    if (!EDIT_STATUSES.includes(body.status)) return NextResponse.json({ error: 'Pick a status from the list.' }, { status: 400 });
    Object.assign(updates, storeStatus(body.status));
    // Someone who asked not to be called stays protected until the user says, on purpose, that calling is fine again.
    if (updates.dnc === false && body.allowCalls !== true) {
      const { data: before } = await ctx.supabase.from('leads').select('status, dnc').eq('id', id).eq('user_id', ctx.userId).maybeSingle();
      if (before && readStatus(before) === 'do_not_call') return NextResponse.json({ error: 'This person asked not to be called.', code: 'DO_NOT_CALL' }, { status: 409 });
    }
  }
  if (Object.keys(updates).length === 0) return NextResponse.json({ error: 'Nothing to save.' }, { status: 400 });
  updates.updated_at = new Date().toISOString();

  const { data, error } = await ctx.supabase
    .from('leads').update(updates).eq('id', id).eq('user_id', ctx.userId).is('deleted_at', null).select('id').maybeSingle();
  if (error) {
    console.error('[v2/leads] edit failed:', error.message);
    const duplicate = error.code === '23505';
    return NextResponse.json({ error: duplicate ? 'Another lead already has this phone number.' : 'Could not save this lead. Try again.' }, { status: duplicate ? 409 : 500 });
  }
  if (!data) return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
  if (updates.status) await remember(ctx.supabase, ctx.userId, [id], body!.status as string);
  // A number that is right again puts the lead back on the list.
  if (updates.phone && !updates.status) await ctx.supabase.from('leads').update({ status: 'new' }).eq('id', id).eq('user_id', ctx.userId).eq('status', 'invalid_phone');
  return NextResponse.json({ ok: true });
}

/** Act on selected leads: delete (kept 30 days, can be restored), restore, or set a status. */
export async function POST(request: NextRequest) {
  const ctx = await signedIn(request);
  if ('fail' in ctx) return ctx.fail;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const ids = (Array.isArray(body?.ids) ? body.ids : []).filter((v): v is string => typeof v === 'string' && UUID.test(v)).slice(0, 500);
  if (ids.length === 0) return NextResponse.json({ error: 'Select at least one lead.' }, { status: 400 });

  const now = new Date().toISOString();
  let updates: Record<string, unknown>;
  if (body?.action === 'delete') updates = { deleted_at: now, deleted_by: ctx.userId, updated_at: now };
  else if (body?.action === 'restore') updates = { deleted_at: null, deleted_by: null, updated_at: now };
  else if (body?.action === 'status' && typeof body.status === 'string' && EDIT_STATUSES.includes(body.status)) updates = { ...storeStatus(body.status), updated_at: now };
  else if (body?.action === 'list') updates = { source: (typeof body.list === 'string' ? body.list.trim().slice(0, 60) : '') || 'manual', updated_at: now };
  else return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });

  let change = ctx.supabase.from('leads').update(updates).eq('user_id', ctx.userId).in('id', ids);
  // A bulk change never lifts "do not call": those people are left as they are.
  if (updates.dnc === false) change = change.not('dnc', 'is', true).not('status', 'in', '("do_not_call","dnc")');
  const { data, error } = await change.select('id');
  if (error) {
    console.error('[v2/leads] bulk action failed:', error.message);
    return NextResponse.json({ error: 'Could not update the selected leads. Try again.' }, { status: 500 });
  }
  if (body?.action === 'status') await remember(ctx.supabase, ctx.userId, (data ?? []).map((row) => row.id as string), body.status as string);
  return NextResponse.json({ ok: true, affected: (data ?? []).length, kept: updates.dnc === false ? ids.length - (data ?? []).length : 0 });
}

/** Leads table: search, paging, and each lead's last call. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const access = await requireWorkspaceFromRequest(request, supabase, user.id);
  if (isWorkspaceError(access)) return access;

  const params = new URL(request.url).searchParams;
  const page = Math.max(0, Number(params.get('page') ?? 0));
  const q = (params.get('q') ?? '').replace(/[%,()]/g, ' ').trim().slice(0, 80);

  const sort = SORTS[params.get('sort') ?? ''] ?? SORTS.newest;
  const statuses = STATUS_FILTER[params.get('status') ?? ''];

  // An export reads everything that matches, 500 at a time.
  const size = params.get('all') === '1' ? 500 : PAGE;
  let query = supabase
    .from('leads')
    .select('*', { count: 'exact' })
    .eq('user_id', user.id)
    .is('deleted_at', null)
    .order(sort.column, { ascending: sort.ascending, nullsFirst: false })
    .order('id', { ascending: true })
    .range(page * size, page * size + size - 1);
  const wanted = params.get('status') ?? '';
  if (statuses) query = query.in('status', statuses);
  // "New" is for people never called. The last call is stamped on the lead when it ends.
  if (wanted === 'new') query = query.is('last_called_at', null);
  if (wanted === 'tried') query = query.not('last_called_at', 'is', null);
  if (wanted === 'interested') query = query.eq('disposition', 'interested');
  if (wanted === 'contacted') query = query.or('disposition.is.null,disposition.neq.interested');
  const list = (params.get('list') ?? '').slice(0, 60);
  if (list) query = query.eq('source', list);
  if (params.get('company')) query = query.eq('company', params.get('company')!.slice(0, 120));
  const id = params.get('id') ?? '';
  if (/^[0-9a-f-]{36}$/i.test(id)) query = query.eq('id', id);
  if (q) query = query.or(`name.ilike.%${q}%,company.ilike.%${q}%,phone.ilike.%${q}%`);

  const { data, error, count } = await query;
  if (error) {
    console.error('[v2/leads] query failed:', error.message);
    return NextResponse.json({ error: 'Could not load your leads' }, { status: 500 });
  }

  const rows = (data ?? []) as Array<Record<string, unknown>>;
  const ids = rows.map((r) => r.id as string);
  const lastCall = new Map<string, { at: string; answered: boolean; count: number; result: string; reached: boolean }>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data: calls } = await supabase
      .from('calls')
      .select('id, lead_id, direction, status, disposition, answered_at, duration_seconds, from_number, to_number, created_at')
      .eq('user_id', user.id)
      .in('lead_id', ids.slice(i, i + 100))
      .order('created_at', { ascending: false })
      .limit(1000);
    for (const c of calls ?? []) {
      const key = c.lead_id as string;
      const prev = lastCall.get(key);
      const reached = callResult(c as unknown as CallRowLite) === 'connected';
      if (prev) { prev.count += 1; prev.reached ||= reached; }
      else lastCall.set(key, { at: c.created_at as string, answered: Boolean(c.answered_at), count: 1, result: (c.disposition as string | null) ?? callResult(c as unknown as CallRowLite), reached });
    }
  }

  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  const leads = rows.map((r) => {
    const id = r.id as string;
    const name = str(r.name);
    return {
      id,
      name: name && !/^unknown/i.test(name) ? name : null,
      company: str(r.company),
      title: str(r.title) ?? str(r.job_title),
      phone: str(r.phone),
      email: str(r.email),
      notes: str(r.notes),
      addedAt: str(r.created_at),
      status: seenStatus(readStatus(r), { tries: lastCall.get(id)?.count ?? 0, pickedUp: lastCall.get(id)?.reached ?? false }),
      list: str(r.source),
      callbackAt: str(r.callback_at),
      calls: lastCall.get(id)?.count ?? 0,
      lastCallAt: lastCall.get(id)?.at ?? null,
      lastResult: lastCall.get(id)?.result ?? null,
      lastCallAnswered: lastCall.get(id)?.answered ?? false,
    };
  });

  return NextResponse.json({ leads, total: count ?? leads.length, page, pageSize: size });
}
