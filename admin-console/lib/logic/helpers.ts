/**
 * Small pure helpers shared by admin panel sections: env checklist,
 * slugs, website-lead statuses and source labels.
 *
 * No imports, no I/O — unit tested with `node --experimental-strip-types --test`.
 */

// ─── Env checklist ─────────────────────────────────────────────────────

export interface EnvCheck {
  name: string;
  /** Any of these names satisfies the check (first is the one to set). */
  alternatives?: string[];
  group: 'Core' | 'Billing' | 'Voice' | 'Email' | 'Analytics' | 'AI' | 'Ops';
  required: boolean;
  purpose: string;
}

export const ENV_CHECKS: EnvCheck[] = [
  { name: 'NEXT_PUBLIC_SUPABASE_URL', group: 'Core', required: true, purpose: 'Database + auth URL' },
  { name: 'NEXT_PUBLIC_SUPABASE_ANON_KEY', group: 'Core', required: true, purpose: 'Browser auth key' },
  {
    name: 'SUPABASE_SERVICE_ROLE_KEY',
    alternatives: ['SUPABASE_SECRET_KEY'],
    group: 'Core',
    required: true,
    purpose: 'Server-side reads for webhooks and this panel',
  },
  { name: 'NEXT_PUBLIC_APP_URL', alternatives: ['APP_URL'], group: 'Core', required: true, purpose: 'Absolute links in emails and redirects' },
  { name: 'CRON_SECRET', group: 'Ops', required: true, purpose: 'Protects scheduled jobs' },
  { name: 'INTERNAL_API_SECRET', group: 'Ops', required: false, purpose: 'Server-to-server calls' },
  { name: 'BILLING_ENABLED', group: 'Billing', required: true, purpose: 'Turns paywall + checkout on' },
  { name: 'WHOP_COMPANY_API_KEY', group: 'Billing', required: true, purpose: 'Whop API (checkout, memberships)' },
  { name: 'WHOP_COMPANY_ID', group: 'Billing', required: true, purpose: 'Whop company' },
  { name: 'WHOP_WEBHOOK_SECRET', group: 'Billing', required: true, purpose: 'Verifies Whop webhooks' },
  { name: 'TELNYX_API_KEY', group: 'Voice', required: true, purpose: 'Telnyx calls, numbers, balance' },
  { name: 'TELNYX_PUBLIC_KEY', group: 'Voice', required: true, purpose: 'Verifies Telnyx webhooks (fails closed in prod)' },
  { name: 'RESEND_API_KEY', group: 'Email', required: true, purpose: 'Transactional email + lead alerts' },
  { name: 'EMAIL_FROM', group: 'Email', required: false, purpose: 'Sender address' },
  { name: 'LEADS_NOTIFY_EMAIL', group: 'Email', required: false, purpose: 'Where website leads are emailed' },
  { name: 'NEXT_PUBLIC_POSTHOG_KEY', alternatives: ['NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN', 'POSTHOG_KEY'], group: 'Analytics', required: false, purpose: 'Product + site analytics capture' },
  { name: 'POSTHOG_PERSONAL_API_KEY', group: 'Analytics', required: false, purpose: 'Lets this panel read visitor counts' },
  { name: 'POSTHOG_PROJECT_ID', group: 'Analytics', required: false, purpose: 'PostHog project for visitor counts' },
  { name: 'GROQ_API_KEY', alternatives: ['GEMINI_API_KEY', 'OPENAI_API_KEY'], group: 'AI', required: true, purpose: 'Call analysis + AI briefs' },
  { name: 'VAPID_PUBLIC_KEY', group: 'Ops', required: false, purpose: 'Browser push notifications' },
];

export interface EnvCheckResult extends EnvCheck {
  set: boolean;
  /** Which name is set (may be an alternative). Never the value. */
  setAs: string | null;
}

/** Which names are set to a non-blank value. Values never leave this function. */
export function checkEnv(env: Record<string, string | undefined>, checks: readonly EnvCheck[] = ENV_CHECKS): EnvCheckResult[] {
  return checks.map((c) => {
    const names = [c.name, ...(c.alternatives ?? [])];
    const setAs = names.find((n) => typeof env[n] === 'string' && env[n]!.trim() !== '') ?? null;
    return { ...c, set: setAs != null, setAs };
  });
}

// ─── Slugs ─────────────────────────────────────────────────────────────

/** Lowercase ASCII slug, words joined by '-', max `max` chars; 'untitled' when empty. */
export function slugify(input: string, max = 80): string {
  const s = input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '');
  return s || 'untitled';
}

/** `base`, or `base-2`, `base-3`… — the first not in `taken`. */
export function uniqueSlug(base: string, taken: Iterable<string>, max = 80): string {
  const set = new Set(taken);
  const root = base.slice(0, max);
  if (!set.has(root)) return root;
  for (let i = 2; i < 10_000; i++) {
    const suffix = `-${i}`;
    const candidate = `${root.slice(0, max - suffix.length).replace(/-+$/g, '')}${suffix}`;
    if (!set.has(candidate)) return candidate;
  }
  return `${root.slice(0, max - 9)}-${Date.now().toString(36).slice(-8)}`;
}

// ─── Website leads ─────────────────────────────────────────────────────

export const LEAD_STATUSES = ['new', 'contacted', 'qualified', 'won', 'lost', 'spam'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_STATUS_TONE: Record<string, 'info' | 'warn' | 'accent' | 'success' | 'danger' | 'neutral'> = {
  new: 'info',
  contacted: 'warn',
  qualified: 'accent',
  won: 'success',
  lost: 'danger',
  closed: 'neutral',
  spam: 'neutral',
};

export function isLeadStatus(v: unknown): v is LeadStatus {
  return typeof v === 'string' && (LEAD_STATUSES as readonly string[]).includes(v);
}

export interface LeadSourceFields {
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  referrer?: string | null;
}

/** Hostname of a referrer URL without "www."; null when not a URL. */
export function referrerHost(ref: string | null | undefined): string | null {
  if (!ref) return null;
  try {
    const h = new URL(ref).hostname.toLowerCase().replace(/^www\./, '');
    return h || null;
  } catch {
    return null;
  }
}

/** "google / cpc", "linkedin.com (referral)", or "direct". */
export function leadSourceLabel(lead: LeadSourceFields, ownHosts: readonly string[] = ['growthdialer.com']): string {
  const src = lead.utm_source?.trim();
  if (src) {
    const med = lead.utm_medium?.trim();
    return med ? `${src.toLowerCase()} / ${med.toLowerCase()}` : src.toLowerCase();
  }
  const host = referrerHost(lead.referrer);
  if (host && !ownHosts.some((h) => host === h || host.endsWith(`.${h}`))) return `${host} (referral)`;
  return 'direct';
}

/** Count rows per label, largest first (ties alphabetical). */
export function countBy<T>(rows: readonly T[], label: (row: T) => string): { label: string; count: number }[] {
  const map = new Map<string, number>();
  for (const r of rows) {
    const k = label(r);
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([l, count]) => ({ label: l, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** Only http(s) links or in-panel paths are stored on reminders. */
export function safeLink(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (!s) return null;
  if (s.startsWith('/') && !s.startsWith('//')) return s.slice(0, 2000);
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString().slice(0, 2000) : null;
  } catch {
    return null;
  }
}

/** Parse a money input ("1,234.50", "$99") to a non-negative number with 2 decimals; null if invalid. */
export function parseUsd(v: unknown): number | null {
  if (typeof v !== 'string' && typeof v !== 'number') return null;
  const n = Number(String(v).replace(/[$,\s]/g, ''));
  if (!Number.isFinite(n) || n < 0 || n > 10_000_000) return null;
  return Math.round(n * 100) / 100;
}

/** "2026-12" or "2026-12-05" → "2026-12-01"; null when invalid. */
export function parseMonth(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const m = v.trim().match(/^(\d{4})-(\d{2})/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  if (y < 2020 || y > 2100 || mo < 1 || mo > 12) return null;
  return `${m[1]}-${m[2]}-01`;
}

// ─── Console env checklist ─────────────────────────────────────────────

/** Env the Founder Console deployment itself reads. Names only; values never leave the server. */
export const CONSOLE_ENV_CHECKS: EnvCheck[] = [
  { name: 'ADMIN_EMAIL', group: 'Core', required: false, purpose: 'The one allowed email (defaults to the founder address)' },
  { name: 'ADMIN_SESSION_SECRET', group: 'Core', required: false, purpose: 'Signs sessions and reset links (≥ 32 bytes); derived from the database key when unset' },
  { name: 'ADMIN_ENCRYPTION_KEY', group: 'Core', required: false, purpose: 'Encrypts the authenticator secret, hashes recovery codes (≥ 32 chars); derived from the database key when unset' },
  { name: 'ADMIN_SETUP_TOKEN', group: 'Core', required: false, purpose: 'Optional: first-run setup without the emailed link' },
  { name: 'SUPABASE_URL', alternatives: ['NEXT_PUBLIC_SUPABASE_URL'], group: 'Core', required: true, purpose: 'Product database URL' },
  { name: 'SUPABASE_SERVICE_ROLE_KEY', alternatives: ['SUPABASE_SECRET_KEY'], group: 'Core', required: true, purpose: 'Server-side reads across tenants' },
  { name: 'WHOP_SANDBOX', group: 'Billing', required: true, purpose: 'Must match the product ("false" for live revenue)' },
  { name: 'BILLING_ACCESS_GRANDFATHERED_BEFORE', group: 'Billing', required: false, purpose: 'Same cutoff as the product, for numbers-releasing counts' },
  { name: 'VERCEL_API_TOKEN', group: 'Ops', required: false, purpose: 'Product deploys feed + product env checklist' },
  { name: 'VERCEL_PROJECT_ID', group: 'Ops', required: false, purpose: 'The product project on Vercel' },
  { name: 'VERCEL_TEAM_ID', group: 'Ops', required: false, purpose: 'Only if the product project is in a team' },
  { name: 'TELNYX_API_KEY', group: 'Voice', required: false, purpose: 'Voice balance in the status strip' },
  { name: 'RESEND_API_KEY', group: 'Email', required: false, purpose: 'Emailed password-reset links' },
  { name: 'ADMIN_EMAIL_FROM', alternatives: ['EMAIL_FROM'], group: 'Email', required: false, purpose: 'Sender for reset emails (verified domain)' },
  { name: 'ADMIN_CONSOLE_URL', group: 'Ops', required: false, purpose: 'Base URL in reset links (default https://admin.growthdialer.com)' },
  { name: 'PRODUCT_URL', group: 'Ops', required: false, purpose: '“Open product” link' },
];
