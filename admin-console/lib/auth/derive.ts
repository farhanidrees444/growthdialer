/**
 * Console secrets without hand-made env values.
 *
 * An explicit ADMIN_SESSION_SECRET / ADMIN_ENCRYPTION_KEY always wins. When one
 * is missing, a key is derived (HMAC-SHA256) from the database service key that
 * the deployment already holds, with a separate label per use, so nobody has to
 * invent, paste or store another secret. Rotating the service key without
 * setting explicit values signs the founder out and needs a re-setup of the
 * authenticator (use a recovery code), so set explicit values before rotating.
 *
 * No server-only import: proxy.ts (Node runtime) reads the session secret too.
 */
import { createHmac } from 'node:crypto';

function clean(raw: string | undefined): string | null {
  if (!raw) return null;
  const v = raw.trim().replace(/^["']|["']$/g, '').replace(/[\r\n]+/g, '');
  return v || null;
}

function base(): string | null {
  const v = clean(process.env.SUPABASE_SERVICE_ROLE_KEY) ?? clean(process.env.SUPABASE_SECRET_KEY);
  return v && v.length >= 32 ? v : null;
}

export function derivedSecret(label: 'session' | 'encryption'): string | null {
  const b = base();
  if (!b) return null;
  return createHmac('sha256', b).update(`growthdialer-console:${label}:v1`).digest('hex');
}

export function resolveSessionSecret(): string | null {
  const v = clean(process.env.ADMIN_SESSION_SECRET);
  if (v && new TextEncoder().encode(v).length >= 32) return v;
  return derivedSecret('session');
}

export function resolveEncryptionKey(): string | null {
  const v = clean(process.env.ADMIN_ENCRYPTION_KEY);
  if (v && v.length >= 32) return v;
  return derivedSecret('encryption');
}
