/**
 * Server-only data loader for the founder dashboard (/admin).
 *
 * Call only after the platform-admin check: it uses the service-role client
 * and reads across every tenant. Every source fails soft — a failed or slow
 * query becomes `null` and the page shows "unavailable" for that tile.
 */
import { cache } from 'react';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { createServiceClient } from '@/lib/supabase/service';
import { BILLING_CATALOG } from '@/lib/billing/catalog';
import { whopSandbox } from '@/lib/billing/whop';
import { isBillingEnabled } from '@/lib/billing/billing-flag';
import { isGrandfatheredBillingAccess } from '@/lib/billing/access-rollout';
import { hasSubscriptionAccess } from '@/lib/billing/catalog';
import { telephonyRequest } from '@/lib/telephony/telnyx/http';
import { readTelephonyApiKey } from '@/lib/telephony/telnyx/env';
import { SAMPLE_LEAD_SOURCE, SAMPLE_LEAD_TAG } from '@/lib/onboarding/sample-leads';
import {
  activationStep,
  computeFunnel,
  type FunnelResult,
  type FunnelStepKey,
  type FunnelUser,
  type FunnelWindow,
} from '@/lib/admin/funnel';
import {
  computeMoney,
  isFailedPayment,
  isPaying,
  isTrial,
  NUMBER_RELEASE_ALERT_DAYS,
  sameBillingEnvironment,
  emailDomain,
  signupSource,
  type MoneySummary,
  type PriceTable,
  type SubscriptionRow,
} from '@/lib/admin/metrics';

const DAY_MS = 86_400_000;
const QUERY_TIMEOUT_MS = 8_000;
const BALANCE_TIMEOUT_MS = 4_000;
/** Users read from auth (1000 per page). */
const MAX_USER_PAGES = 10;
/** Signups checked one by one for the funnel; older ones beyond this are left out. */
const MAX_FUNNEL_USERS = 500;
const FUNNEL_CONCURRENCY = 8;
const RECENT_SIGNUPS = 25;
const MAX_SUB_ROWS = 5_000;
const MAX_ACTIVE_CALL_ROWS = 10_000;

export const PRICES: PriceTable = BILLING_CATALOG;

export interface FailedPaymentRow {
  userId: string;
  emailDomain: string;
  plan: string;
  cycle: string;
  seats: number;
  status: string;
  updatedAt: string | null;
  periodEnd: string | null;
}

export interface SignupRow {
  id: string;
  email: string;
  emailDomain: string;
  createdAt: string;
  source: string;
  authMethod: string;
  planState: string;
  planTone: 'success' | 'info' | 'warn' | 'danger' | 'neutral';
  step: FunnelStepKey;
}

export interface UsageSummary {
  callsToday: number | null;
  calls7d: number | null;
  connected7d: number | null;
  outbound7d: number | null;
  numbersOwned: number | null;
  numbersReleasingSoon: number | null;
  dialingUsers7d: number | null;
  signedInUsers7d: number | null;
}

export interface BalanceInfo {
  amount: number;
  currency: string;
  availableCredit: number | null;
}

export interface OpsSummary {
  balance: BalanceInfo | null;
  balanceConfigured: boolean;
  deploy: {
    env: string | null;
    sha: string | null;
    ref: string | null;
    message: string | null;
    url: string | null;
  };
  billingEnabled: boolean;
  billingSandbox: boolean;
  dbConfigured: boolean;
}

export interface FounderData {
  generatedAt: number;
  money: MoneySummary | null;
  failedPayments: FailedPaymentRow[];
  funnel: FunnelResult | null;
  funnelCapped: boolean;
  usage: UsageSummary;
  ops: OpsSummary;
  signups: SignupRow[] | null;
  totalUsers: number | null;
  usersCapped: boolean;
}

/** Resolve to null on error or timeout; never throws. */
export async function soft<T>(work: PromiseLike<T> | (() => PromiseLike<T>), ms = QUERY_TIMEOUT_MS): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const p = typeof work === 'function' ? work() : work;
    return await Promise.race([
      Promise.resolve(p),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
      }),
    ]);
  } catch (err) {
    console.error('[ADMIN] source failed:', err instanceof Error ? err.message : err);
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

type CountResult = { count: number | null; error: unknown };

async function count(query: PromiseLike<CountResult>): Promise<number | null> {
  const res = await soft(query);
  if (!res || res.error) {
    if (res?.error) console.error('[ADMIN] count failed:', res.error);
    return null;
  }
  return res.count ?? 0;
}

export async function listAllUsers(db: SupabaseClient): Promise<{ users: User[]; capped: boolean } | null> {
  const users: User[] = [];
  for (let page = 1; page <= MAX_USER_PAGES; page++) {
    const res = await soft(db.auth.admin.listUsers({ page, perPage: 1000 }));
    if (!res || res.error) return page === 1 ? null : { users, capped: true };
    const batch = res.data.users ?? [];
    users.push(...batch);
    if (batch.length < 1000) return { users, capped: false };
  }
  return { users, capped: true };
}

export async function loadSubscriptions(db: SupabaseClient): Promise<SubscriptionRow[] | null> {
  const res = await soft(
    db
      .from('subscriptions')
      .select(
        'user_id, plan, billing_cycle, seats, status, current_period_start, current_period_end, cancel_at_period_end, created_at, updated_at, billing_provider, whop_sandbox',
      )
      .limit(MAX_SUB_ROWS)
      .abortSignal(AbortSignal.timeout(QUERY_TIMEOUT_MS)),
  );
  if (!res || res.error) {
    if (res?.error) console.error('[ADMIN] subscriptions failed:', res.error.message);
    return null;
  }
  const sandbox = whopSandbox();
  return ((res.data ?? []) as SubscriptionRow[]).filter((r) => sameBillingEnvironment(r, sandbox));
}

/** GET /v2/balance on the voice account, with a short timeout. */
export async function loadBalance(): Promise<BalanceInfo | null> {
  if (!readTelephonyApiKey()) return null;
  const res = await soft(
    () =>
      telephonyRequest<{ data?: { balance?: string; currency?: string; available_credit?: string } }>('/balance', {
        signal: AbortSignal.timeout(BALANCE_TIMEOUT_MS),
      }),
    BALANCE_TIMEOUT_MS + 500,
  );
  const amount = Number(res?.data?.balance);
  if (!res?.data || !Number.isFinite(amount)) return null;
  const credit = Number(res.data.available_credit);
  return {
    amount,
    currency: res.data.currency ?? 'USD',
    availableCredit: Number.isFinite(credit) ? credit : null,
  };
}

/** Whether one row exists. Errors read as "unknown" (false) without failing the page. */
async function exists(query: PromiseLike<{ data: unknown[] | null; error: unknown }>): Promise<boolean> {
  const res = await soft(query);
  return Boolean(res && !res.error && Array.isArray(res.data) && res.data.length > 0);
}

async function pool<T, R>(items: readonly T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return out;
}

/**
 * Per-user activation checks. The funnel is strict, so later checks only run
 * for users who passed the earlier ones — most signups need one or two queries.
 */
async function buildFunnelUsers(
  db: SupabaseClient,
  userIds: readonly string[],
  numberOwners: Set<string> | null,
  paidUsers: Set<string>,
): Promise<FunnelUser[]> {
  const sig = () => AbortSignal.timeout(QUERY_TIMEOUT_MS);
  return pool(userIds, FUNNEL_CONCURRENCY, async (id) => {
    const user: FunnelUser = {
      id,
      hasNumber: false,
      hasLeads: false,
      placedCall: false,
      connectedCall: false,
      paid: paidUsers.has(id),
    };

    user.hasNumber = numberOwners
      ? numberOwners.has(id)
      : await exists(db.from('purchased_numbers').select('id').eq('user_id', id).limit(1).abortSignal(sig()));
    if (!user.hasNumber) return user;

    user.hasLeads = await exists(
      db
        .from('leads')
        .select('id')
        .eq('user_id', id)
        .is('deleted_at', null)
        .or(`source.is.null,source.neq.${SAMPLE_LEAD_SOURCE}`)
        .or(`tags.is.null,tags.not.cs.{${SAMPLE_LEAD_TAG}}`)
        .limit(1)
        .abortSignal(sig()),
    );
    if (!user.hasLeads) return user;

    user.placedCall = await exists(
      db.from('calls').select('id').eq('user_id', id).eq('direction', 'outbound').limit(1).abortSignal(sig()),
    );
    if (!user.placedCall) return user;

    user.connectedCall = await exists(
      db
        .from('calls')
        .select('id')
        .eq('user_id', id)
        .eq('direction', 'outbound')
        .neq('status', 'voicemail')
        .or('answered_at.not.is.null,duration_seconds.gt.0')
        .limit(1)
        .abortSignal(sig()),
    );
    return user;
  });
}

function planState(sub: SubscriptionRow | undefined, now: number): Pick<SignupRow, 'planState' | 'planTone'> {
  if (!sub) return { planState: 'No plan', planTone: 'neutral' };
  const name = (sub.plan && PRICES[sub.plan]?.name) || sub.plan || 'Plan';
  if (isPaying(sub, PRICES, now)) {
    return {
      planState: `${name} · ${sub.billing_cycle === 'annual' ? 'annual' : 'monthly'}${sub.cancel_at_period_end ? ' · cancelling' : ''}`,
      planTone: sub.cancel_at_period_end ? 'warn' : 'success',
    };
  }
  if (isTrial(sub, now)) return { planState: `${name} · trial`, planTone: 'info' };
  if (isFailedPayment(sub)) return { planState: `${name} · ${sub.status?.replace('_', ' ')}`, planTone: 'danger' };
  return { planState: `${name} · ${sub.status ?? 'unknown'}`, planTone: 'neutral' };
}

// ─── Per-request memoised sources ─────────────────────────────────────
// The admin shell (layout) and the page render in the same request; these
// make sure each heavy source is read once per request.

export const getAllUsers = cache(async (): Promise<{ users: User[]; capped: boolean } | null> => {
  const db = createServiceClient();
  return db ? listAllUsers(db) : null;
});

export const getSubscriptions = cache(async (): Promise<SubscriptionRow[] | null> => {
  const db = createServiceClient();
  return db ? loadSubscriptions(db) : null;
});

export const getBalance = cache(loadBalance);

/** loadFounderDashboard, memoised per request and window. */
export const getFounderDashboard = cache((windowDays: FunnelWindow) => loadFounderDashboard(windowDays));

export async function loadFounderDashboard(windowDays: FunnelWindow): Promise<FounderData> {
  const now = Date.now();
  const deploy = {
    env: process.env.VERCEL_ENV ?? null,
    sha: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
    ref: process.env.VERCEL_GIT_COMMIT_REF ?? null,
    message: process.env.VERCEL_GIT_COMMIT_MESSAGE?.split('\n')[0].slice(0, 120) ?? null,
    url: process.env.VERCEL_URL ?? null,
  };
  const db = createServiceClient();
  const emptyUsage: UsageSummary = {
    callsToday: null,
    calls7d: null,
    connected7d: null,
    outbound7d: null,
    numbersOwned: null,
    numbersReleasingSoon: null,
    dialingUsers7d: null,
    signedInUsers7d: null,
  };
  const baseOps = {
    balanceConfigured: Boolean(readTelephonyApiKey()),
    deploy,
    billingEnabled: isBillingEnabled(),
    billingSandbox: whopSandbox(),
  };

  if (!db) {
    return {
      generatedAt: now,
      money: null,
      failedPayments: [],
      funnel: null,
      funnelCapped: false,
      usage: emptyUsage,
      ops: { ...baseOps, balance: await getBalance(), dbConfigured: false },
      signups: null,
      totalUsers: null,
      usersCapped: false,
    };
  }

  const sig = () => AbortSignal.timeout(QUERY_TIMEOUT_MS);
  const dayStart = new Date(now - (now % DAY_MS)).toISOString();
  const weekAgo = new Date(now - 7 * DAY_MS).toISOString();
  const releaseHorizon = new Date(now + NUMBER_RELEASE_ALERT_DAYS * DAY_MS).toISOString();

  const [
    usersRes,
    subs,
    balance,
    callsToday,
    calls7d,
    outbound7d,
    connected7d,
    numbersOwned,
    numberOwnersRes,
    releaseCandidates,
    activeCallRows,
  ] = await Promise.all([
    getAllUsers(),
    getSubscriptions(),
    getBalance(),
    count(db.from('calls').select('id', { count: 'exact', head: true }).gte('created_at', dayStart).abortSignal(sig())),
    count(db.from('calls').select('id', { count: 'exact', head: true }).gte('created_at', weekAgo).abortSignal(sig())),
    count(
      db
        .from('calls')
        .select('id', { count: 'exact', head: true })
        .eq('direction', 'outbound')
        .gte('created_at', weekAgo)
        .abortSignal(sig()),
    ),
    count(
      db
        .from('calls')
        .select('id', { count: 'exact', head: true })
        .eq('direction', 'outbound')
        .neq('status', 'voicemail')
        .or('answered_at.not.is.null,duration_seconds.gt.0')
        .gte('created_at', weekAgo)
        .abortSignal(sig()),
    ),
    count(db.from('purchased_numbers').select('id', { count: 'exact', head: true }).eq('status', 'active').abortSignal(sig())),
    // Everyone who ever held a number (small table; capped).
    soft(db.from('purchased_numbers').select('user_id').limit(20_000).abortSignal(sig())),
    // Same selection as the nightly release job, looking a few days ahead.
    soft(
      db
        .from('purchased_numbers')
        .select('user_id, next_billing_date')
        .eq('status', 'active')
        .is('stripe_subscription_id', null)
        .lt('next_billing_date', releaseHorizon)
        .limit(1_000)
        .abortSignal(sig()),
    ),
    soft(
      db
        .from('calls')
        .select('user_id')
        .eq('direction', 'outbound')
        .gte('created_at', weekAgo)
        .limit(MAX_ACTIVE_CALL_ROWS)
        .abortSignal(sig()),
    ),
  ]);

  const users = usersRes?.users ?? null;
  const subByUser = new Map<string, SubscriptionRow>();
  for (const s of subs ?? []) subByUser.set(s.user_id, s);
  const paidUsers = new Set(
    (subs ?? []).filter((s) => isPaying(s, PRICES, now) || isFailedPayment(s)).map((s) => s.user_id),
  );

  const numberOwners =
    numberOwnersRes && !numberOwnersRes.error
      ? new Set(((numberOwnersRes.data ?? []) as { user_id: string }[]).map((r) => r.user_id))
      : null;

  // Money
  const money = subs ? computeMoney(subs, PRICES, now) : null;
  const userById = new Map((users ?? []).map((u) => [u.id, u]));
  const failedPayments: FailedPaymentRow[] = (money?.failedPayments ?? []).slice(0, 50).map((s) => ({
    userId: s.user_id,
    emailDomain: emailDomain(userById.get(s.user_id)?.email),
    plan: (s.plan && PRICES[s.plan]?.name) || s.plan || '—',
    cycle: s.billing_cycle ?? 'monthly',
    seats: Number(s.seats ?? 1),
    status: s.status ?? 'unknown',
    updatedAt: s.updated_at ?? null,
    periodEnd: s.current_period_end ?? null,
  }));

  // Numbers releasing soon: not covered by a plan (or grandfathering), date within horizon.
  let numbersReleasingSoon: number | null = null;
  if (releaseCandidates && !releaseCandidates.error && subs) {
    const rows = (releaseCandidates.data ?? []) as { user_id: string; next_billing_date: string | null }[];
    numbersReleasingSoon = rows.filter((r) => {
      const sub = subByUser.get(r.user_id);
      if (sub && hasSubscriptionAccess(sub.status ?? '', sub.current_period_end ?? null, now)) return false;
      const u = userById.get(r.user_id);
      if (!sub && u && isGrandfatheredBillingAccess(u.created_at, false, u.email_confirmed_at || u.phone_confirmed_at)) {
        return false;
      }
      return true;
    }).length;
  }

  const dialingUsers7d =
    activeCallRows && !activeCallRows.error
      ? new Set(((activeCallRows.data ?? []) as { user_id: string | null }[]).map((r) => r.user_id).filter(Boolean)).size
      : null;
  const signedInUsers7d = users
    ? users.filter((u) => u.last_sign_in_at && Date.parse(u.last_sign_in_at) >= now - 7 * DAY_MS).length
    : null;

  // Funnel cohort + recent signups (one activation pass covers both).
  let funnel: FunnelResult | null = null;
  let funnelCapped = false;
  let signups: SignupRow[] | null = null;
  if (users) {
    const sorted = [...users].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    const windowStart = now - windowDays * DAY_MS;
    const cohortAll = sorted.filter((u) => Date.parse(u.created_at) >= windowStart);
    const cohort = cohortAll.slice(0, MAX_FUNNEL_USERS);
    funnelCapped = cohortAll.length > cohort.length;
    const recent = sorted.slice(0, RECENT_SIGNUPS);

    const ids = [...new Set([...cohort.map((u) => u.id), ...recent.map((u) => u.id)])];
    const activation = await buildFunnelUsers(db, ids, numberOwners, paidUsers);
    const byId = new Map(activation.map((a) => [a.id, a]));

    funnel = computeFunnel(cohort.map((u) => byId.get(u.id)!).filter(Boolean));
    signups = recent.map((u) => {
      const meta = { ...(u.app_metadata ?? {}), ...(u.user_metadata ?? {}) } as Record<string, unknown>;
      const a = byId.get(u.id);
      return {
        id: u.id,
        email: u.email ?? '',
        emailDomain: emailDomain(u.email),
        createdAt: u.created_at,
        source: signupSource(u.user_metadata as Record<string, unknown> | undefined),
        authMethod: typeof meta.provider === 'string' ? meta.provider : 'email',
        ...planState(subByUser.get(u.id), now),
        step: a ? activationStep(a) : 'signed_up',
      };
    });
  }

  return {
    generatedAt: now,
    money,
    failedPayments,
    funnel,
    funnelCapped,
    usage: {
      callsToday,
      calls7d,
      connected7d,
      outbound7d,
      numbersOwned,
      numbersReleasingSoon,
      dialingUsers7d,
      signedInUsers7d,
    },
    ops: { ...baseOps, balance, dbConfigured: true },
    signups,
    totalUsers: users?.length ?? null,
    usersCapped: usersRes?.capped ?? false,
  };
}
