import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { UUID, peopleOf, teamOf } from '@/lib/v2/team-server';

const MAX = 5000;
const STEP = 200;

/**
 * Hand leads to someone in the team: the ones picked, or a whole list. They move out of your list into theirs.
 * With `back`, leads you handed over return to you.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const db = createServiceClient();
  const team = await teamOf(supabase, user.id);
  if (team.role === 'rep' || !db) return NextResponse.json({ error: 'Only the owner and managers can hand out leads.' }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { to?: unknown; ids?: unknown; list?: unknown; back?: unknown } | null;
  const ids = (Array.isArray(body?.ids) ? body.ids : []).filter((v): v is string => typeof v === 'string' && UUID.test(v)).slice(0, MAX);
  const list = typeof body?.list === 'string' && body.list.trim() ? body.list.trim().slice(0, 60) : null;
  const people = (await peopleOf(team.ownerId)).filter((p) => p.status === 'active' && p.userId);
  const to = people.find((p) => p.userId === body?.to && p.userId !== user.id);
  if (!to) return NextResponse.json({ error: 'Choose someone who is in your team.' }, { status: 400 });

  if (body?.back === true) {
    let affected = 0;
    for (let i = 0; i < ids.length; i += STEP) {
      const { data, error } = await db.from('leads').update({ user_id: user.id, given_by: null }).eq('user_id', to.userId!).eq('given_by', user.id).in('id', ids.slice(i, i + STEP)).select('id');
      if (error) { console.error('[v2/team] take back failed:', error.message); return NextResponse.json({ error: 'We could not bring these leads back. Try again.' }, { status: 500 }); }
      affected += data?.length ?? 0;
    }
    // The news about it goes too, when the leads were taken back right away.
    if (affected) await db.from('activities').update({ metadata: { undone: true } }).eq('user_id', to.userId!).eq('type', 'import').contains('metadata', { from: user.id }).gte('created_at', new Date(Date.now() - 600_000).toISOString());
    return NextResponse.json({ ok: true, affected });
  }

  const mine: Array<{ id: string; phone: string | null }> = [];
  if (list) {
    for (let from = 0; from < MAX; from += 1000) {
      const { data, error } = await db.from('leads').select('id, phone').eq('user_id', user.id).is('deleted_at', null).eq('source', list).order('id').range(from, from + 999);
      if (error) { console.error('[v2/team] list failed:', error.message); return NextResponse.json({ error: 'We could not read this list. Try again.' }, { status: 500 }); }
      mine.push(...((data ?? []) as typeof mine));
      if ((data ?? []).length < 1000) break;
    }
  } else {
    for (let i = 0; i < ids.length; i += STEP) {
      const { data } = await db.from('leads').select('id, phone').eq('user_id', user.id).is('deleted_at', null).in('id', ids.slice(i, i + STEP));
      mine.push(...((data ?? []) as typeof mine));
    }
  }
  if (mine.length === 0) return NextResponse.json({ error: 'Select at least one lead.' }, { status: 400 });

  // Someone they already have stays with you, so nobody gets the same person twice.
  const theirs = new Set<string>();
  const phones = [...new Set(mine.map((l) => l.phone).filter((v): v is string => Boolean(v)))];
  for (let i = 0; i < phones.length; i += STEP) {
    const { data } = await db.from('leads').select('phone').eq('user_id', to.userId!).is('deleted_at', null).in('phone', phones.slice(i, i + STEP));
    for (const row of data ?? []) theirs.add(row.phone as string);
  }
  const go = mine.filter((l) => !l.phone || !theirs.has(l.phone)).map((l) => l.id);
  const moved: string[] = [];
  for (let i = 0; i < go.length; i += STEP) {
    const { data, error } = await db.from('leads').update({ user_id: to.userId, given_by: user.id, workspace_id: null }).eq('user_id', user.id).in('id', go.slice(i, i + STEP)).select('id');
    if (error) {
      console.error('[v2/team] give failed:', error.message);
      if (moved.length === 0) return NextResponse.json({ error: 'We could not hand over these leads. Try again.' }, { status: 500 });
      break;
    }
    moved.push(...(data ?? []).map((r) => r.id as string));
  }
  if (moved.length) {
    const by = people.find((p) => p.userId === user.id)?.name ?? 'Your team';
    const { error } = await db.from('activities').insert({ user_id: to.userId, type: 'import', description: `${by} handed over ${moved.length} leads`, metadata: { given: moved.length, by, from: user.id } });
    if (error) console.warn('[v2/team] news skipped:', error.message);
  }
  return NextResponse.json({ ok: true, affected: moved.length, kept: mine.length - go.length, name: to.name, ids: moved });
}
