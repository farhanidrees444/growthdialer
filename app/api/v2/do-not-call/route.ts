import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import { toE164 } from '@/lib/phone';

const MAX = 2000;

async function signedIn(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { fail: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) } as const;
  const access = await requireWorkspaceFromRequest(request, supabase, user.id);
  if (isWorkspaceError(access)) return { fail: access } as const;
  return { supabase, userId: user.id } as const;
}

/** How many people must never be called. */
export async function GET(request: NextRequest) {
  const ctx = await signedIn(request);
  if ('fail' in ctx) return ctx.fail;
  const { count, error } = await ctx.supabase.from('leads').select('id', { count: 'exact', head: true })
    .eq('user_id', ctx.userId).is('deleted_at', null).or('dnc.eq.true,status.eq.do_not_call');
  if (error) {
    console.error('[v2/do-not-call] count failed:', error.message);
    return NextResponse.json({ error: 'Could not load your list' }, { status: 500 });
  }
  return NextResponse.json({ count: count ?? 0 });
}

/**
 * Add numbers that must never be called. A lead with that number is marked; a
 * number nobody has yet is kept as a lead that cannot be called, because the
 * check before every call looks at the leads.
 */
export async function POST(request: NextRequest) {
  const ctx = await signedIn(request);
  if ('fail' in ctx) return ctx.fail;
  const body = (await request.json().catch(() => null)) as { numbers?: unknown } | null;
  const typed = (Array.isArray(body?.numbers) ? body.numbers : []).filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  if (typed.length === 0) return NextResponse.json({ error: 'Add at least one number.' }, { status: 400 });
  if (typed.length > MAX) return NextResponse.json({ error: `Add up to ${MAX.toLocaleString('en-US')} numbers at a time.` }, { status: 400 });
  const good = [...new Set(typed.map((v) => toE164(v.trim())).filter((v): v is string => Boolean(v)))];
  const unread = typed.length - typed.filter((v) => toE164(v.trim())).length;
  if (good.length === 0) return NextResponse.json({ error: 'We could not read these numbers. Write each with its country code, for example +1 415 555 0100.' }, { status: 400 });

  const now = new Date().toISOString();
  const marked = new Set<string>();
  for (let i = 0; i < good.length; i += 200) {
    const { data, error } = await ctx.supabase.from('leads')
      .update({ dnc: true, status: 'do_not_call', updated_at: now })
      .eq('user_id', ctx.userId).is('deleted_at', null).in('phone', good.slice(i, i + 200)).select('phone');
    if (error) {
      console.error('[v2/do-not-call] mark failed:', error.message);
      return NextResponse.json({ error: 'We could not save this list. Try again.' }, { status: 500 });
    }
    for (const row of data ?? []) marked.add(row.phone as string);
  }
  const fresh = good.filter((phone) => !marked.has(phone));
  for (let i = 0; i < fresh.length; i += 500) {
    const { error } = await ctx.supabase.from('leads').insert(fresh.slice(i, i + 500).map((phone) => ({
      user_id: ctx.userId, name: 'Unknown Lead', phone, source: 'Do not call', status: 'do_not_call', dnc: true, created_at: now, updated_at: now,
    })));
    if (error) {
      console.error('[v2/do-not-call] add failed:', error.message);
      return NextResponse.json({ error: 'We could not save this list. Try again.' }, { status: 500 });
    }
  }
  return NextResponse.json({ added: good.length, unread });
}
