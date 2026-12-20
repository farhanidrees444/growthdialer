import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';

const PAGE = 50;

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

  let query = supabase
    .from('leads')
    .select('*', { count: 'exact' })
    .eq('user_id', user.id)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .range(page * PAGE, page * PAGE + PAGE - 1);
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
  const lastCall = new Map<string, { at: string; answered: boolean; count: number }>();
  if (ids.length) {
    const { data: calls } = await supabase
      .from('calls')
      .select('lead_id, created_at, answered_at')
      .eq('user_id', user.id)
      .in('lead_id', ids)
      .order('created_at', { ascending: false })
      .limit(2000);
    for (const c of calls ?? []) {
      const key = c.lead_id as string;
      const prev = lastCall.get(key);
      if (prev) prev.count += 1;
      else lastCall.set(key, { at: c.created_at as string, answered: Boolean(c.answered_at), count: 1 });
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
      status: str(r.status) ?? 'new',
      callbackAt: str(r.callback_at),
      calls: lastCall.get(id)?.count ?? 0,
      lastCallAt: lastCall.get(id)?.at ?? null,
      lastCallAnswered: lastCall.get(id)?.answered ?? false,
    };
  });

  return NextResponse.json({ leads, total: count ?? leads.length, page, pageSize: PAGE });
}
