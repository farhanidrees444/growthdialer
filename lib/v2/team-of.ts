import type { SupabaseClient } from '@supabase/supabase-js';
import type { MyTeam } from '@/lib/v2/team';

/** The team someone is in. Everyone else leads their own, even when nobody is in it yet. */
export async function teamOf(supabase: SupabaseClient, userId: string): Promise<MyTeam> {
  const { data, error } = await supabase.from('team_people').select('owner_id, role').eq('user_id', userId).eq('status', 'active').limit(1).maybeSingle();
  if (error) console.warn('[team] lookup skipped:', error.message);
  return data ? { ownerId: data.owner_id as string, role: data.role === 'manager' ? 'manager' : 'rep' } : { ownerId: userId, role: 'owner' };
}
