import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';

/** The lists the user's leads are in, with how many are in each. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const access = await requireWorkspaceFromRequest(request, supabase, user.id);
  if (isWorkspaceError(access)) return access;

  const lists = new Map<string, number>();
  for (let from = 0; from < 20_000; from += 1000) {
    const { data, error } = await supabase
      .from('leads').select('source').eq('user_id', user.id).is('deleted_at', null)
      .order('id', { ascending: true }).range(from, from + 999);
    if (error) {
      console.error('[v2/lists] failed:', error.message);
      return NextResponse.json({ error: 'Could not load your lists' }, { status: 500 });
    }
    for (const row of data ?? []) { const name = (row.source as string | null)?.trim(); if (name) lists.set(name, (lists.get(name) ?? 0) + 1); }
    if ((data ?? []).length < 1000) break;
  }
  return NextResponse.json({ lists: [...lists.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count) });
}
