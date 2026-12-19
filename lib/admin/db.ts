/**
 * Server-only plumbing for the admin panel's own tables.
 *
 * Every read goes through `readTable`, which never throws: a missing table
 * (migration not run yet), a missing service key or a query error becomes a
 * typed failure the page renders as a hint instead of crashing.
 */
import type { PostgrestError, SupabaseClient, User } from '@supabase/supabase-js';
import { createServiceClient } from '@/lib/supabase/service';
import { getPlatformAdmin } from '@/lib/admin/access';

export const ADMIN_MIGRATION = '20261219210000_admin_panel.sql';

export type TableFailure = 'no_db' | 'missing_table' | 'error';

export type TableResult<T> =
  | { ok: true; rows: T[] }
  | { ok: false; reason: TableFailure; message: string };

/** PostgREST / Postgres codes for "relation or column does not exist". */
export function isMissingRelation(error: Pick<PostgrestError, 'code' | 'message'> | null | undefined): boolean {
  if (!error) return false;
  const code = String(error.code ?? '');
  if (['42P01', 'PGRST205', '42703', 'PGRST204'].includes(code)) return true;
  return /does not exist|could not find the (table|.*column)/i.test(error.message ?? '');
}

export function failureMessage(reason: TableFailure, table?: string): string {
  if (reason === 'no_db') return 'Service role key is not set (SUPABASE_SERVICE_ROLE_KEY), so admin data cannot be read.';
  if (reason === 'missing_table') return `Run migration ${ADMIN_MIGRATION} in Supabase${table ? ` (table ${table} is missing)` : ''}.`;
  return 'The query failed. Check the server log for [ADMIN].';
}

export function adminDb(): SupabaseClient | null {
  return createServiceClient();
}

/** Run a select and normalise the outcome. */
export async function readTable<T>(
  table: string,
  build: (db: SupabaseClient) => PromiseLike<{ data: unknown; error: PostgrestError | null }>,
): Promise<TableResult<T>> {
  const db = adminDb();
  if (!db) return { ok: false, reason: 'no_db', message: failureMessage('no_db') };
  try {
    const { data, error } = await build(db);
    if (error) {
      const reason: TableFailure = isMissingRelation(error) ? 'missing_table' : 'error';
      if (reason === 'error') console.error(`[ADMIN] ${table} read failed:`, error.message);
      return { ok: false, reason, message: failureMessage(reason, table) };
    }
    return { ok: true, rows: (Array.isArray(data) ? data : data ? [data] : []) as T[] };
  } catch (err) {
    console.error(`[ADMIN] ${table} read threw:`, err instanceof Error ? err.message : err);
    return { ok: false, reason: 'error', message: failureMessage('error') };
  }
}

/** Result of a mutation, safe to return from a server action to the client. */
export type ActionResult = { ok: true; id?: string } | { ok: false; error: string };

/**
 * For server actions and /api/admin/* handlers: the signed-in platform admin
 * plus a service client, or a failure. Re-checks admin on every call.
 */
export async function adminContext(): Promise<
  { ok: true; admin: User; db: SupabaseClient } | { ok: false; error: string; status: 401 | 404 | 503 }
> {
  const admin = await getPlatformAdmin();
  if (!admin) return { ok: false, error: 'Not found', status: 404 };
  const db = adminDb();
  if (!db) return { ok: false, error: failureMessage('no_db'), status: 503 };
  return { ok: true, admin, db };
}

/** Turn a write error into a message for the admin (internal UI; vendor names allowed). */
export function writeError(error: PostgrestError | null | undefined, table: string): string {
  if (!error) return 'Something went wrong.';
  if (isMissingRelation(error)) return failureMessage('missing_table', table);
  if (error.code === '23505') return 'That name or slug is already used.';
  if (error.code === '23514') return 'A value is out of range or too long.';
  console.error(`[ADMIN] ${table} write failed:`, error.message);
  return 'Save failed. Check the server log for [ADMIN].';
}
