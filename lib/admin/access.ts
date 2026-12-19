import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { isPlatformAdminEmail } from '@/lib/auth/platform-admin';

/**
 * The signed-in platform admin, or null. Requires a confirmed email so an
 * unconfirmed sign-up that happens to use an admin address never qualifies.
 * Never throws: any auth failure reads as "not an admin".
 */
export async function getPlatformAdmin(): Promise<User | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user?.id || !user.email_confirmed_at) return null;
    return isPlatformAdminEmail(user.email) ? user : null;
  } catch {
    return null;
  }
}
