import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { sendTeamInvite } from '@/lib/email/team-invite';
import { callResult, mergeLegs, type CallRowLite } from '@/lib/v2/call-view';
import { localReader } from '@/lib/v2/local-reader';
import { INVITE_DAYS, cleanEmail, isInviteRole, mayChange, mayInvite, numbersOf, type InviteRole, type TeamRole } from '@/lib/v2/team';
import { UUID, hashToken, newToken, peopleOf, seatsOf, teamOf, withinTime } from '@/lib/v2/team-server';

const PERIODS = new Set([1, 7, 30, 90]);
const MAX = 20_000;
const APP = (process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? 'https://app.growthdialer.com').replace(/\/+$/, '');
const fail = (error: string, status: number, code?: string) => NextResponse.json({ error, ...(code ? { code } : {}) }, { status });

async function lead(request: NextRequest | null) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { fail: fail('Unauthorized', 401) } as const;
  const team = await teamOf(supabase, user.id);
  const db = createServiceClient();
  if (!db) return { fail: fail('Teams are not ready yet. Try again later.', 503) } as const;
  if (request) {
    if (team.role === 'rep') return { fail: fail('Only the owner and managers can do this.', 403) } as const;
    const limited = await enforceRateLimit(request, 'invitation', user.id);
    if (limited) return { fail: limited } as const;
  }
  return { supabase, db, user, team } as const;
}

/** The people in the team. With `days`, also what each of them did. A rep only learns whose team it is. */
export async function GET(request: NextRequest) {
  const ctx = await lead(null);
  if ('fail' in ctx) return ctx.fail;
  const { db, user, team } = ctx;
  const people = await peopleOf(team.ownerId);
  if (team.role === 'rep') return NextResponse.json({ me: user.id, role: 'rep', owner: people[0]?.name ?? '', people: [], seats: 0, numbers: [] });

  const params = new URL(request.url).searchParams;
  const days = Number(params.get('days') ?? 0);
  const { seats, paid } = await seatsOf(team.ownerId);
  const base = { me: user.id, role: team.role, owner: people[0]?.name ?? '', people, seats, paid };
  if (!PERIODS.has(days)) return NextResponse.json({ ...base, numbers: [] });

  const now = new Date();
  const ids = people.filter((p) => p.status === 'active' && p.userId).map((p) => p.userId!);
  const since = new Date(now.getTime() - (days * 2 + 1) * 86_400_000).toISOString();
  const rows: Array<CallRowLite & { user_id: string }> = [];
  for (let from = 0; from < MAX; from += 1000) {
    const { data, error } = await db.from('calls').select('id, user_id, direction, status, disposition, answered_at, duration_seconds, from_number, to_number, created_at, started_at')
      .in('user_id', ids).gte('created_at', since).order('created_at', { ascending: false }).range(from, from + 999);
    if (error) { console.error('[v2/team] calls failed:', error.message); return fail('Could not load your team', 500); }
    rows.push(...((data ?? []) as Array<CallRowLite & { user_id: string }>));
    if ((data ?? []).length < 1000) break;
  }
  const mine = withinTime(rows, people);
  const calls = ids.flatMap((id) => mergeLegs(mine.filter((r) => r.user_id === id)).map((r) => ({
    by: id, direction: r.direction === 'inbound' ? 'incoming' as const : 'outgoing' as const, result: callResult(r), disposition: r.disposition, seconds: r.duration_seconds ?? 0, at: r.started_at ?? r.created_at,
  })));
  return NextResponse.json({ ...base, numbers: numbersOf(ids, calls, days, localReader(params.get('tz')), now) });
}

/** Invite someone, or make a new link for someone who was invited before. */
export async function POST(request: NextRequest) {
  const ctx = await lead(request);
  if ('fail' in ctx) return ctx.fail;
  const { db, user, team } = ctx;
  const body = (await request.json().catch(() => null)) as { email?: unknown; role?: unknown } | null;
  const email = cleanEmail(body?.email);
  if (!email) return fail('Enter a full email address, for example sara@company.com.', 400);
  const role = isInviteRole(body?.role) ? body.role : 'rep';
  if (!mayInvite(team.role, role)) return fail('Only the owner can invite a manager.', 403);

  const people = await peopleOf(team.ownerId);
  const same = people.find((p) => p.email.toLowerCase() === email);
  if (same?.status === 'active') return fail(same.role === 'owner' ? 'That is the owner of this team.' : `${same.name} is already in the team.`, 409);
  const { seats, paid } = await seatsOf(team.ownerId);
  if (!same && people.length >= seats) return fail(paid ? `All ${seats} seats of your plan are used. Add seats in Billing, or take someone out first.` : `A trial has room for ${seats} people, and all places are used.`, 422, 'NO_SEAT');

  const token = newToken();
  const row = { role, token_hash: hashToken(token), expires_at: new Date(Date.now() + INVITE_DAYS * 86_400_000).toISOString() };
  const { error } = same?.id
    ? await db.from('team_people').update(row).eq('id', same.id).eq('owner_id', team.ownerId).eq('status', 'invited')
    : await db.from('team_people').insert({ ...row, owner_id: team.ownerId, email, status: 'invited' });
  if (error) { console.error('[v2/team] invite failed:', error.message); return fail('We could not make this invitation. Try again.', 500); }

  const link = `${APP}/join/${token}`;
  const me = people.find((p) => p.userId === user.id);
  const sent = await sendTeamInvite({ to: email, from: me?.name ?? 'A colleague', fromEmail: user.email ?? '', role, link });
  if (!sent.ok) console.warn('[v2/team] invite email not sent:', sent.error);
  return NextResponse.json({ ok: true, link, emailed: sent.ok, email });
}

/** Change what someone may do, or take them out. Their leads that came from the team go back to the owner. */
export async function PATCH(request: NextRequest) {
  const ctx = await lead(request);
  if ('fail' in ctx) return ctx.fail;
  const { db, team } = ctx;
  const body = (await request.json().catch(() => null)) as { id?: unknown; role?: unknown; remove?: unknown } | null;
  const id = typeof body?.id === 'string' && UUID.test(body.id) ? body.id : '';
  const { data: person } = id ? await db.from('team_people').select('id, user_id, role, status').eq('id', id).eq('owner_id', team.ownerId).in('status', ['invited', 'active']).maybeSingle() : { data: null };
  if (!person) return fail('This person is not in your team.', 404);
  if (!mayChange(team.role, person.role as TeamRole)) return fail('Only the owner can do this.', 403);

  if (body?.remove === true) {
    if (person.status === 'invited') {
      const { error } = await db.from('team_people').delete().eq('id', id).eq('owner_id', team.ownerId).eq('status', 'invited');
      if (error) { console.error('[v2/team] cancel failed:', error.message); return fail('We could not take this invitation back. Try again.', 500); }
      return NextResponse.json({ ok: true, back: 0 });
    }
    const { error } = await db.from('team_people').update({ status: 'left', left_at: new Date().toISOString(), token_hash: null }).eq('id', id).eq('owner_id', team.ownerId);
    if (error) { console.error('[v2/team] remove failed:', error.message); return fail('We could not take this person out. Try again.', 500); }
    const { count: back, error: backErr } = await db.from('leads').update({ user_id: team.ownerId, given_by: null }, { count: 'exact' }).eq('user_id', person.user_id as string).not('given_by', 'is', null);
    if (backErr) console.error('[v2/team] leads did not come back:', backErr.message);
    return NextResponse.json({ ok: true, back: back ?? 0, ...(backErr ? { stuck: true } : {}) });
  }

  const role = isInviteRole(body?.role) ? (body.role as InviteRole) : null;
  if (!role) return fail('Choose Rep or Manager.', 400);
  if (team.role !== 'owner') return fail('Only the owner can change this.', 403);
  const { error } = await db.from('team_people').update({ role }).eq('id', id).eq('owner_id', team.ownerId);
  if (error) { console.error('[v2/team] role failed:', error.message); return fail('We could not change this. Try again.', 500); }
  return NextResponse.json({ ok: true });
}
