import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '@/lib/env';

let client: SupabaseClient | null | undefined;

/** Service-role client for the product's Supabase project, or null when env is missing. Server only. */
export function serviceDb(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = env.supabaseUrl();
  const key = env.supabaseServiceKey();
  client = url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
  return client;
}
