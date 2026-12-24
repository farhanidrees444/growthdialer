import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { readInvitation } from '@/lib/v2/join-server';
import { JOIN_WORDS } from '@/lib/v2/team';

/** Join a team with the link from an invitation. Every rule is checked again here. */
export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, 'invitation');
  if (limited) return limited;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  const invitation = await readInvitation(typeof body?.token === 'string' ? body.token : '', user);
  if (!invitation) return NextResponse.json({ error: JOIN_WORDS.gone }, { status: 404 });
  if (invitation.problem) return NextResponse.json({ error: JOIN_WORDS[invitation.problem] }, { status: 409 });
  const db = createServiceClient();
  const { data, error } = db ? await db.from('team_people')
    .update({ status: 'active', user_id: user.id, joined_at: new Date().toISOString(), token_hash: null, expires_at: null })
    .eq('id', invitation.id).eq('status', 'invited').select('id').maybeSingle() : { data: null, error: null };
  if (error || !data) {
    if (error) console.error('[v2/team] join failed:', error.message);
    return NextResponse.json({ error: 'We could not add you to the team. Try again.' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
