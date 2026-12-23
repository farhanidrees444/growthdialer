import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { planOf } from '@/lib/v2/plan-server';

/** The account's plan and what it opens, for the app to show or lock features. The server checks again on every action. */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json(await planOf(supabase, user.id));
}
