import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { resolveInboundBrowserCredential } from '@/lib/inbound/browser-credential';
import { dialVoiceLeg, telnyxCallAction } from '@/lib/inbound/telnyx-actions';
import { getActiveCallControlAppId } from '@/lib/voice/configure-connection';
import { legOf, listenOn, ownSide, passFor } from '@/lib/v2/listen-server';
import { UUID } from '@/lib/v2/team-server';
import { teamOf } from '@/lib/v2/team-of';

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
const ROLES = { listen: 'monitor', speak: 'whisper', join: 'barge' } as const;

async function manager() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { fail: fail('Unauthorized', 401) } as const;
  const team = await teamOf(supabase, user.id);
  const db = createServiceClient();
  if (team.role === 'rep' || !db) return { fail: fail('Only the owner and managers can listen.', 403) } as const;
  if (!(await listenOn(db, team.ownerId))) return { fail: fail('Listening to live calls comes with a plan.', 403) } as const;
  return { user, team, db } as const;
}

/** Ring the manager's own browser and put it on the colleague's call, only hearing. */
export async function POST(request: NextRequest) {
  const ctx = await manager();
  if ('fail' in ctx) return ctx.fail;
  const { user, team, db } = ctx;
  const body = (await request.json().catch(() => null)) as { person?: unknown; key?: unknown } | null;
  const person = typeof body?.person === 'string' && UUID.test(body.person) ? body.person : '';
  const key = typeof body?.key === 'string' && UUID.test(body.key) ? body.key : '';
  if (!person || !key || person === user.id) return fail('Choose a colleague who is on a call.', 400);
  if (person !== team.ownerId) {
    const { data: member } = await db.from('team_people').select('id').eq('owner_id', team.ownerId).eq('user_id', person).eq('status', 'active').maybeSingle();
    if (!member) return fail('This person is not in your team.', 404);
  }
  const { data: call } = await db.from('calls').select('id, status, telnyx_call_id, telnyx_webrtc_leg_id')
    .eq('user_id', person).is('ended_at', null).not('answered_at', 'is', null).neq('status', 'completed').gte('answered_at', new Date(Date.now() - 2 * 3600_000).toISOString())
    .order('created_at', { ascending: false }).limit(1).maybeSingle();
  const side = call ? ownSide(call) : null;
  if (!side) return fail('This call is over.', 409);

  const [app, credential, { data: number }] = await Promise.all([
    getActiveCallControlAppId(), resolveInboundBrowserCredential(db, user.id),
    db.from('purchased_numbers').select('phone_number').eq('user_id', team.ownerId).neq('status', 'released').order('is_default', { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!app || !credential || !number) return fail('Your phone line is not ready. Reload the page and try again.', 503);
  const rung = await dialVoiceLeg({
    connectionId: app, to: `sip:${credential.sipUsername}@sip.telnyx.com`, from: number.phone_number as string, timeoutSecs: 20, timeLimitSecs: 3600,
    headers: [{ name: 'X-GD-Listen', value: key }], clientState: { gd_listen: true }, supervise: { callControlId: side, role: 'monitor' },
  });
  if (!rung.ok || !rung.call_control_id) { console.error('[listen] not started | call:', call!.id, rung.status, rung.detail); return fail('We could not put you on this call. Try again.', 502); }
  console.log('[listen] started | call:', call!.id);
  return NextResponse.json({ pass: passFor(user.id, rung.call_control_id) });
}

/** Change between hearing only, speaking to the colleague, and joining the call. */
export async function PATCH(request: NextRequest) {
  const ctx = await manager();
  if ('fail' in ctx) return ctx.fail;
  const body = (await request.json().catch(() => null)) as { pass?: unknown; mode?: unknown } | null;
  const leg = legOf(ctx.user.id, body?.pass), role = ROLES[body?.mode as keyof typeof ROLES];
  if (!leg || !role) return fail('This call is over.', 400);
  return (await telnyxCallAction(leg, 'switch_supervisor_role', { role })) ? NextResponse.json({ ok: true }) : fail('We could not change this. Try again.', 502);
}
