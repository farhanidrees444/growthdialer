import 'server-only';
import { serviceDb } from '@/lib/data/supabase';

/**
 * The single founder-credentials row in public.admin_console_auth
 * (migration supabase/migrations/20261219230000_admin_console_auth.sql).
 * Service role only. Never return this row to the client.
 */
export interface AuthRow {
  email: string;
  password_hash: string;
  totp_secret: string;
  recovery_code_hashes: string[];
  failed_attempts: number;
  locked_until: string | null;
  totp_last_step: number | null;
  reset_sent_at: string | null;
  updated_at: string;
}

const COLUMNS =
  'email, password_hash, totp_secret, recovery_code_hashes, failed_attempts, locked_until, totp_last_step, reset_sent_at, updated_at';

export type AuthRowResult = { ok: true; row: AuthRow | null } | { ok: false; reason: 'no_db' | 'missing_table' | 'error' };

function missing(code: string | undefined, message: string | undefined): boolean {
  return ['42P01', 'PGRST205'].includes(String(code ?? '')) || /does not exist|could not find the table/i.test(message ?? '');
}

export async function readAuthRow(): Promise<AuthRowResult> {
  const db = serviceDb();
  if (!db) return { ok: false, reason: 'no_db' };
  try {
    const { data, error } = await db
      .from('admin_console_auth')
      .select(COLUMNS)
      .eq('id', 1)
      .abortSignal(AbortSignal.timeout(8_000))
      .maybeSingle();
    if (error) {
      if (missing(error.code, error.message)) return { ok: false, reason: 'missing_table' };
      console.error('[CONSOLE] auth row read failed:', error.code);
      return { ok: false, reason: 'error' };
    }
    if (!data) return { ok: true, row: null };
    const row = data as AuthRow;
    return {
      ok: true,
      row: {
        ...row,
        recovery_code_hashes: Array.isArray(row.recovery_code_hashes) ? row.recovery_code_hashes : [],
        failed_attempts: Number(row.failed_attempts ?? 0),
        totp_last_step: row.totp_last_step == null ? null : Number(row.totp_last_step),
      },
    };
  } catch (err) {
    console.error('[CONSOLE] auth row read threw:', err instanceof Error ? err.name : 'unknown');
    return { ok: false, reason: 'error' };
  }
}

export type AuthPatch = Partial<Omit<AuthRow, 'updated_at'>>;

export async function updateAuthRow(patch: AuthPatch): Promise<boolean> {
  const db = serviceDb();
  if (!db) return false;
  const { error } = await db.from('admin_console_auth').update(patch).eq('id', 1);
  if (error) console.error('[CONSOLE] auth row update failed:', error.code);
  return !error;
}

/** Insert the one row. 'exists' when setup already happened (primary key id = 1). */
export async function insertAuthRow(row: Omit<AuthRow, 'updated_at' | 'reset_sent_at' | 'locked_until'>): Promise<'ok' | 'exists' | 'error'> {
  const db = serviceDb();
  if (!db) return 'error';
  const { error } = await db.from('admin_console_auth').insert({ id: 1, ...row });
  if (!error) return 'ok';
  if (error.code === '23505') return 'exists';
  console.error('[CONSOLE] auth row insert failed:', error.code);
  return 'error';
}

export function lockStateOf(row: Pick<AuthRow, 'failed_attempts' | 'locked_until'>) {
  const until = row.locked_until ? Date.parse(row.locked_until) : NaN;
  return { failedAttempts: row.failed_attempts ?? 0, lockedUntil: Number.isFinite(until) ? until : null };
}
