import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { trialNumber } from '@/lib/v2/trial-number';
import { planOf } from '@/lib/v2/plan-server';
import { peopleOf, teamOf } from '@/lib/v2/team-server';

/** The account's plan and what it opens, for the app to show or lock features. The server checks again on every action. */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const [plan, team] = await Promise.all([planOf(supabase, user.id), teamOf(supabase, user.id)]);
  const owner = team.role === 'owner' ? null : (await peopleOf(team.ownerId))[0]?.name ?? null;
  return NextResponse.json({ ...plan, callsFrom: plan.trial && !plan.trial.over ? trialNumber() : null, team: { role: team.role, owner } });
}
