/** Server-only: accounts list and account detail for the Customers section (service-role reads across tenants). */
import 'server-only';
import { cache } from 'react';
import type { User } from '@supabase/supabase-js';
import { serviceDb } from '@/lib/data/supabase';
import { memo, soft } from '@/lib/data/soft';
import { PRICES } from '@/lib/data/repo';
import { getAllUsers, getSubscriptions } from '@/lib/data/load';
import { isFailedPayment, isPaying, isTrial, monthlyRevenue, type SubscriptionRow } from '@/lib/logic/metrics';
import { accountHealth, type HealthResult } from '@/lib/logic/kpis';
import type { UserFacts } from '@/lib/logic/users';

const DAY_MS = 86_400_000;
const CALL_LOOKBACK_DAYS = 90;
const MAX_CALL_ROWS = 50_000;

export interface AccountRow {
  id: string;
  email: string;
  createdAt: string;
  lastSignInAt: string | null;
  planLabel: string;
  planTone: 'success' | 'info' | 'warn' | 'danger' | 'neutral';
  seats: number | null;
  mrr: number;
  numbers: number | null;
  lastCallAt: string | null;
  calls30d: number | null;
  health: HealthResult;
  sub: SubscriptionRow | null;
}

export interface AccountsData {
  rows: AccountRow[] | null;
  /** Reasons a column could not be filled. */
  notes: string[];
  callsCapped: boolean;
  usersCapped: boolean;
}

export function planSummary(
  sub: SubscriptionRow | null | undefined,
  now: number,
): { label: string; tone: AccountRow['planTone']; paying: boolean; trial: boolean; failed: boolean; cancelling: boolean } {
  if (!sub) return { label: 'No plan', tone: 'neutral', paying: false, trial: false, failed: false, cancelling: false };
  const prices = PRICES;
  const name = sub.plan === 'trial' ? 'Trial' : (sub.plan && prices[sub.plan]?.name) || sub.plan || 'Plan';
  const paying = isPaying(sub, prices, now);
  const trial = !paying && isTrial(sub, now);
  const failed = isFailedPayment(sub);
  const cancelling = paying && Boolean(sub.cancel_at_period_end);
  if (paying) {
    return {
      label: `${name} · ${sub.billing_cycle === 'annual' ? 'annual' : 'monthly'}${cancelling ? ' · cancelling' : ''}`,
      tone: cancelling ? 'warn' : 'success',
      paying,
      trial,
      failed,
      cancelling,
    };
  }
  if (trial) return { label: name === 'Trial' ? 'Trial' : `${name} · trial`, tone: 'info', paying, trial, failed, cancelling };
  if (failed) return { label: `${name} · ${String(sub.status).replace('_', ' ')}`, tone: 'danger', paying, trial, failed, cancelling };
  return { label: `${name} · ${sub.status ?? 'unknown'}`, tone: 'neutral', paying, trial, failed, cancelling };
}

/** Facts for the Users strip and the Customers segment filter (lib/logic/users.ts). */
export function accountFacts(a: AccountRow, now: number): UserFacts {
  const plan = planSummary(a.sub, now);
  return {
    createdAt: a.createdAt,
    lastCallAt: a.lastCallAt,
    paying: plan.paying,
    trial: plan.trial,
    failed: plan.failed,
    seats: a.seats,
    status: a.sub?.status ?? null,
    statusUpdatedAt: a.sub?.updated_at ?? null,
  };
}

export const loadAccounts = cache((): Promise<AccountsData> => memo('accounts', 60_000, readAccounts, (a) => a.rows != null && a.notes.length === 0));

async function readAccounts(): Promise<AccountsData> {
  const now = Date.now();
  const notes: string[] = [];
  const db = serviceDb();
  if (!db) return { rows: null, notes: ['Service role key not set.'], callsCapped: false, usersCapped: false };

  const sig = () => AbortSignal.timeout(10_000);
  const since = new Date(now - CALL_LOOKBACK_DAYS * DAY_MS).toISOString();
  const [usersRes, subs, numbersRes, callsRes] = await Promise.all([
    getAllUsers(),
    getSubscriptions(),
    soft(db.from('purchased_numbers').select('user_id').eq('status', 'active').limit(20_000).abortSignal(sig())),
    soft(
      db
        .from('calls')
        .select('user_id, created_at')
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(MAX_CALL_ROWS)
        .abortSignal(sig()),
      12_000,
    ),
  ]);

  if (!usersRes) return { rows: null, notes: ['Users could not be read.'], callsCapped: false, usersCapped: false };

  const subByUser = new Map<string, SubscriptionRow>();
  for (const s of subs ?? []) subByUser.set(s.user_id, s);
  if (!subs) notes.push('Subscriptions could not be read; plan and MRR are blank.');

  let numberCount: Map<string, number> | null = null;
  if (numbersRes && !numbersRes.error) {
    numberCount = new Map();
    for (const r of (numbersRes.data ?? []) as { user_id: string | null }[]) {
      if (r.user_id) numberCount.set(r.user_id, (numberCount.get(r.user_id) ?? 0) + 1);
    }
  } else notes.push('Phone numbers could not be read.');

  let lastCall: Map<string, string> | null = null;
  let calls30: Map<string, number> | null = null;
  let callsCapped = false;
  if (callsRes && !callsRes.error) {
    lastCall = new Map();
    calls30 = new Map();
    const rows = (callsRes.data ?? []) as { user_id: string | null; created_at: string }[];
    callsCapped = rows.length >= MAX_CALL_ROWS;
    const cutoff30 = now - 30 * DAY_MS;
    for (const r of rows) {
      if (!r.user_id) continue;
      if (!lastCall.has(r.user_id)) lastCall.set(r.user_id, r.created_at);
      if (Date.parse(r.created_at) >= cutoff30) calls30.set(r.user_id, (calls30.get(r.user_id) ?? 0) + 1);
    }
  } else notes.push('Calls could not be read; last call and health are approximate.');

  const rows: AccountRow[] = usersRes.users.map((u: User) => {
    const sub = subByUser.get(u.id) ?? null;
    const plan = planSummary(sub, now);
    const last = lastCall?.get(u.id) ?? null;
    return {
      id: u.id,
      email: u.email ?? '(no email)',
      createdAt: u.created_at,
      lastSignInAt: u.last_sign_in_at ?? null,
      planLabel: plan.label,
      planTone: plan.tone,
      seats: sub ? Math.max(1, Number(sub.seats ?? 1) || 1) : null,
      mrr: sub && plan.paying ? monthlyRevenue(sub, PRICES) : 0,
      numbers: numberCount ? (numberCount.get(u.id) ?? 0) : null,
      lastCallAt: last,
      calls30d: calls30 ? (calls30.get(u.id) ?? 0) : null,
      health: accountHealth(
        {
          createdAt: u.created_at,
          lastCallAt: last,
          paying: plan.paying,
          trial: plan.trial,
          failedPayment: plan.failed,
          cancelling: plan.cancelling,
        },
        now,
      ),
      sub,
    };
  });

  rows.sort((a, b) => b.mrr - a.mrr || Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return { rows, notes, callsCapped, usersCapped: usersRes.capped };
}

export interface AccountDetail {
  user: User;
  account: AccountRow | null;
  numbers: { phone_number: string; status: string | null; next_billing_date: string | null; purchased_at: string | null }[] | null;
  recentCalls:
    | {
        id: string;
        created_at: string;
        direction: string | null;
        status: string | null;
        duration_seconds: number | null;
        to_number: string | null;
      }[]
    | null;
  leads: number | null;
  connected30d: number | null;
  outbound30d: number | null;
  workspaces: { workspace_id: string; role: string | null }[] | null;
}

export async function loadAccountDetail(userId: string): Promise<AccountDetail | null> {
  const db = serviceDb();
  if (!db) return null;
  const userRes = await soft(db.auth.admin.getUserById(userId));
  const user = userRes && !userRes.error ? userRes.data.user : null;
  if (!user) return null;

  const now = Date.now();
  const since30 = new Date(now - 30 * DAY_MS).toISOString();
  const sig = () => AbortSignal.timeout(8_000);
  const [accounts, numbersRes, callsRes, leadsRes, outRes, connRes, wsRes] = await Promise.all([
    loadAccounts(),
    soft(
      db
        .from('purchased_numbers')
        .select('phone_number, status, next_billing_date, purchased_at')
        .eq('user_id', userId)
        .order('purchased_at', { ascending: false })
        .limit(50)
        .abortSignal(sig()),
    ),
    soft(
      db
        .from('calls')
        .select('id, created_at, direction, status, duration_seconds, to_number')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(15)
        .abortSignal(sig()),
    ),
    soft(db.from('leads').select('id', { count: 'exact', head: true }).eq('user_id', userId).is('deleted_at', null).abortSignal(sig())),
    soft(
      db
        .from('calls')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('direction', 'outbound')
        .gte('created_at', since30)
        .abortSignal(sig()),
    ),
    soft(
      db
        .from('calls')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('direction', 'outbound')
        .neq('status', 'voicemail')
        .or('answered_at.not.is.null,duration_seconds.gt.0')
        .gte('created_at', since30)
        .abortSignal(sig()),
    ),
    soft(db.from('workspace_members').select('workspace_id, role').eq('user_id', userId).limit(20).abortSignal(sig())),
  ]);

  const ok = <T,>(r: { data: T | null; error: unknown } | null): T | null => (r && !r.error ? r.data : null);
  const cnt = (r: { count: number | null; error: unknown } | null): number | null => (r && !r.error ? (r.count ?? 0) : null);

  return {
    user,
    account: accounts.rows?.find((a) => a.id === userId) ?? null,
    numbers: ok(numbersRes) as AccountDetail['numbers'],
    recentCalls: ok(callsRes) as AccountDetail['recentCalls'],
    leads: cnt(leadsRes),
    outbound30d: cnt(outRes),
    connected30d: cnt(connRes),
    workspaces: ok(wsRes) as AccountDetail['workspaces'],
  };
}
