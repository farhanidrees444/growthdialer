/**
 * Server-only: one read-only snapshot of the product for the AI Team rules
 * (lib/logic/agent-rules.ts). Reuses the console's memoised loaders, adds
 * per-account activation for new accounts and the numbers about to be
 * released. Every source fails soft (null), and the rules skip what is null.
 */
import 'server-only';
import { serviceDb } from '@/lib/data/supabase';
import { soft } from '@/lib/data/soft';
import { PRICES, blogAudits } from '@/lib/data/repo';
import { buildFunnelUsers, getAllUsers, getBalance, getSubscriptions } from '@/lib/data/load';
import { loadAccounts, planSummary } from '@/lib/data/customers';
import { getOpsHealth } from '@/lib/data/ops';
import { getDeployments } from '@/lib/data/vercel';
import { listExpenses, listMarketingLeads, listReminders } from '@/lib/data/store';
import { env } from '@/lib/env';
import { crawlSite } from '@/lib/data/site-check';
import { hasSubscriptionAccess, isGrandfatheredBillingAccess } from '@/lib/logic/billing';
import { computeMoney, expectedMonthRevenue, NUMBER_RELEASE_ALERT_DAYS, previousMonthUtc, revenueForMonth } from '@/lib/logic/metrics';
import { expensesForMonth, monthKeyUtc } from '@/lib/logic/kpis';
import { effectiveDueAt } from '@/lib/logic/snooze';
import { RULES, type AccountSnap, type AgentSnapshot, type ReleasingNumberSnap } from '@/lib/logic/agent-rules';

const DAY_MS = 86_400_000;
/** Activation is checked one account at a time: cap the newest ones. */
const MAX_ACTIVATION_CHECKS = 250;

export async function buildAgentSnapshot(now = Date.now(), opts: { crawl?: boolean } = {}): Promise<AgentSnapshot> {
  const db = serviceDb();
  const [accountsRes, usersRes, subs, ops, deploys, leadsRes, expensesRes, remindersRes, balance] = await Promise.all([
    loadAccounts(),
    getAllUsers(),
    getSubscriptions(),
    getOpsHealth(),
    getDeployments(10),
    listMarketingLeads(300),
    listExpenses(),
    listReminders(false),
    getBalance(),
  ]);

  // Accounts + activation for the ones Paul and Jake look at.
  let accounts: AccountSnap[] | null = null;
  if (accountsRes.rows) {
    const lookback = now - Math.max(RULES.pipelineLookbackDays, RULES.noCallLookbackDays) * DAY_MS;
    const candidates = accountsRes.rows
      .filter((a) => {
        const plan = planSummary(a.sub, now);
        return !plan.paying && (Date.parse(a.createdAt) >= lookback || plan.trial);
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .slice(0, MAX_ACTIVATION_CHECKS);
    const activation = db && candidates.length ? await buildFunnelUsers(db, candidates.map((a) => ({ id: a.id, createdAt: a.createdAt })), null, new Set()) : [];
    const actById = new Map(activation.map((a) => [a.id, a]));

    accounts = accountsRes.rows.map((a) => {
      const plan = planSummary(a.sub, now);
      const act = actById.get(a.id);
      return {
        id: a.id,
        email: a.email,
        createdAt: a.createdAt,
        lastCallAt: a.lastCallAt,
        paying: plan.paying,
        trial: plan.trial,
        failed: plan.failed,
        cancelling: plan.cancelling,
        status: a.sub?.status ?? null,
        periodEnd: a.sub?.current_period_end ?? null,
        plan: a.planLabel,
        mrr: a.mrr,
        hasNumber: act ? act.hasNumber : a.numbers != null ? a.numbers > 0 : null,
        hasLeads: act ? act.hasLeads : null,
        placedCall: act ? act.placedCall : null,
        connectedCall: act ? act.connectedCall : null,
      };
    });
  }

  // Numbers the nightly job will release (same selection as the dashboard, per account).
  let numbersReleasing: ReleasingNumberSnap[] | null = null;
  if (db && subs && usersRes) {
    const res = await soft(
      db
        .from('purchased_numbers')
        .select('user_id, next_billing_date')
        .eq('status', 'active')
        .is('stripe_subscription_id', null)
        .lt('next_billing_date', new Date(now + NUMBER_RELEASE_ALERT_DAYS * DAY_MS).toISOString())
        .order('next_billing_date', { ascending: true })
        .limit(500)
        .abortSignal(AbortSignal.timeout(8_000)),
    );
    if (res && !res.error) {
      const subByUser = new Map(subs.map((s) => [s.user_id, s]));
      const userById = new Map(usersRes.users.map((u) => [u.id, u]));
      const seen = new Set<string>();
      numbersReleasing = [];
      for (const r of (res.data ?? []) as { user_id: string | null; next_billing_date: string | null }[]) {
        if (!r.user_id || seen.has(r.user_id)) continue;
        const sub = subByUser.get(r.user_id);
        if (sub && hasSubscriptionAccess(sub.status ?? '', sub.current_period_end ?? null, now)) continue;
        const u = userById.get(r.user_id);
        if (!sub && u && isGrandfatheredBillingAccess(u.created_at, false, u.email_confirmed_at || u.phone_confirmed_at, env.grandfatherCutoff())) continue;
        seen.add(r.user_id);
        numbersReleasing.push({ userId: r.user_id, email: u?.email ?? null, releaseAt: r.next_billing_date });
      }
    }
  }

  const prod = deploys.ok ? (deploys.rows.find((d) => d.target === 'production') ?? null) : null;

  const posts = blogAudits();
  const money = subs ? computeMoney(subs, PRICES, now) : null;
  const prev = previousMonthUtc(now);
  const thisMonth = monthKeyUtc(now);

  const pages = opts.crawl ? await crawlSite().catch(() => null) : null;

  return {
    now,
    pages,
    accounts,
    calls: {
      failed24h: ops.failedCalls24h,
      total24h: ops.calls24h,
      failed7d: ops.failedCalls7d,
      total7d: ops.calls7d,
    },
    numbersReleasing,
    webhookFailures24h: ops.webhookFailures24h,
    stalledSequences: ops.stalledSequences,
    deploy: prod ? { id: prod.id, state: prod.state, message: prod.message, sha: prod.sha, createdAt: prod.createdAt, url: prod.inspectorUrl ?? prod.url } : null,
    leads: leadsRes.ok
      ? leadsRes.rows.map((l) => ({
          id: l.id,
          name: l.name,
          email: l.email,
          company: l.company,
          createdAt: l.created_at,
          status: l.status,
          intent: l.intent,
          message: l.message,
        }))
      : null,
    posts: posts ? posts.map((p) => ({ slug: p.slug, title: p.title, updated: p.updated, issues: p.issues })) : null,
    money:
      money && subs
        ? {
            mrr: money.mrr,
            churnPct: money.churnPct,
            churnBase: money.churnBase,
            cancelledLast30: money.cancelledLast30,
            revenueLastMonth: revenueForMonth(subs, PRICES, prev.start, prev.end),
            expectedThisMonth: expectedMonthRevenue(subs, PRICES, now),
          }
        : null,
    expenses: expensesRes.ok
      ? {
          thisMonth: expensesForMonth(expensesRes.rows, thisMonth),
          entered: expensesRes.rows.some((e) => String(e.month).slice(0, 10) === thisMonth),
        }
      : null,
    balanceUsd: balance && balance.currency.toUpperCase() === 'USD' ? balance.amount : null,
    reminders: remindersRes.ok
      ? remindersRes.rows.map((r) => ({ id: r.id, title: r.title, dueAt: new Date(effectiveDueAt(r)).toISOString(), link: r.link }))
      : null,
  };
}
