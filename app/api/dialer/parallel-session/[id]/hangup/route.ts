import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { apiForbidden, apiUnauthorized } from '@/lib/api/errors';
import { endOnLine } from '@/lib/parallel-dial/handle-answered';

/** End the call that is on the user's open line. The line itself stays for the next person. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return apiUnauthorized();
  const body = (await request.json().catch(() => ({}))) as { voicemail?: unknown };
  const { data: session } = await supabase.from('parallel_dial_sessions').select('id, user_id, workspace_id, status').eq('id', id).eq('user_id', user.id).maybeSingle();
  if (!session) return apiForbidden('Session not found');
  return NextResponse.json({ ok: await endOnLine(supabase, session, body.voicemail === true) });
}
