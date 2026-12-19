import 'server-only';

/** Read and normalise a server env var (trim whitespace and surrounding quotes). */
export function readEnv(name: string): string | null {
  const raw = process.env[name];
  if (!raw) return null;
  const v = raw.trim().replace(/^["']|["']$/g, '').replace(/[\r\n]+/g, '');
  return v || null;
}

export const DEFAULT_ADMIN_EMAIL = 'farhanidreesiub@gmail.com';

export const env = {
  adminEmail: (): string => (readEnv('ADMIN_EMAIL') ?? DEFAULT_ADMIN_EMAIL).toLowerCase(),
  /** HS256 key for session / reset / setup tokens; null unless at least 32 bytes. */
  sessionSecret: (): string | null => {
    const v = readEnv('ADMIN_SESSION_SECRET');
    return v && new TextEncoder().encode(v).length >= 32 ? v : null;
  },
  /** AES-GCM / HMAC key material; null unless at least 32 characters. */
  encryptionKey: (): string | null => {
    const v = readEnv('ADMIN_ENCRYPTION_KEY');
    return v && v.length >= 32 ? v : null;
  },
  /** One-time first-run token; null unless at least 24 characters. */
  setupToken: (): string | null => {
    const v = readEnv('ADMIN_SETUP_TOKEN');
    return v && v.length >= 24 ? v : null;
  },
  consoleUrl: (): string => (readEnv('ADMIN_CONSOLE_URL') ?? 'https://admin.growthdialer.com').replace(/\/+$/, ''),
  resendKey: (): string | null => readEnv('RESEND_API_KEY'),
  emailFrom: (): string => readEnv('ADMIN_EMAIL_FROM') ?? readEnv('EMAIL_FROM') ?? 'GrowthDialer Console <console@growthdialer.com>',
  supabaseUrl: (): string | null => readEnv('SUPABASE_URL') ?? readEnv('NEXT_PUBLIC_SUPABASE_URL'),
  supabaseServiceKey: (): string | null => readEnv('SUPABASE_SERVICE_ROLE_KEY') ?? readEnv('SUPABASE_SECRET_KEY'),
  telnyxKey: (): string | null => readEnv('TELNYX_API_KEY'),
  vercelToken: (): string | null => readEnv('VERCEL_API_TOKEN'),
  vercelProjectId: (): string | null => readEnv('VERCEL_PROJECT_ID'),
  vercelTeamId: (): string | null => readEnv('VERCEL_TEAM_ID'),
  /** Must match the product's WHOP_SANDBOX so test purchases do not count as revenue. */
  whopSandbox: (): boolean => readEnv('WHOP_SANDBOX') !== 'false',
  grandfatherCutoff: (): string | null => readEnv('BILLING_ACCESS_GRANDFATHERED_BEFORE'),
};

/** Env names the sign-in flow needs that are missing or too short (names only). */
export function authConfigProblems(): string[] {
  const out: string[] = [];
  if (!env.sessionSecret()) out.push('ADMIN_SESSION_SECRET (≥ 32 bytes)');
  if (!env.encryptionKey()) out.push('ADMIN_ENCRYPTION_KEY (≥ 32 chars)');
  if (!env.supabaseUrl()) out.push('SUPABASE_URL');
  if (!env.supabaseServiceKey()) out.push('SUPABASE_SERVICE_ROLE_KEY');
  return out;
}
