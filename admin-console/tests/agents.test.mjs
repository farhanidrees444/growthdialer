import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AGENTS,
  AGENT_IDS,
  allowedActions,
  decide,
  decisionQueue,
  inboxCounts,
  inInboxTab,
  isWaiting,
  mergeOp,
  runGrid,
  schedulerOnline,
  staleFindingIds,
} from "../lib/logic/agents.ts";
import {
  agentSourcesOk,
  avaRules,
  finnRules,
  firstNameFromEmail,
  jakeRules,
  markRules,
  paulRules,
  pipelineCounts,
  pipelineStage,
  runAllRules,
} from "../lib/logic/agent-rules.ts";

const NOW = Date.parse("2026-12-19T12:00:00Z");
const D = 86_400_000;
const H = 3_600_000;
const iso = (ms) => new Date(ms).toISOString();

const acct = (patch = {}) => ({
  id: "u1",
  email: "jane.doe@acme.com",
  createdAt: iso(NOW - 10 * D),
  lastCallAt: null,
  paying: false,
  trial: true,
  failed: false,
  cancelling: false,
  status: "trialing",
  periodEnd: iso(NOW + 5 * D),
  plan: "Trial",
  mrr: 0,
  hasNumber: false,
  hasLeads: false,
  placedCall: false,
  connectedCall: false,
  ...patch,
});

const snap = (patch = {}) => ({
  now: NOW,
  accounts: [],
  calls: { failed24h: 0, total24h: 0, failed7d: 0, total7d: 0 },
  numbersReleasing: [],
  webhookFailures24h: { count: 0, lastError: null, lastAt: null },
  stalledSequences: 0,
  deploy: null,
  leads: [],
  posts: [],
  money: { mrr: 1000, churnPct: 1, churnBase: 50, cancelledLast30: 0, revenueLastMonth: 1000, expectedThisMonth: 1000 },
  expenses: { thisMonth: 200, entered: true },
  balanceUsd: 100,
  reminders: [],
  ...patch,
});

// ─── Config ────────────────────────────────────────────────────────────

test("every agent has a role, owns list and colour", () => {
  for (const id of AGENT_IDS) {
    const a = AGENTS[id];
    assert.equal(a.id, id);
    assert.ok(a.name && a.role && a.description);
    assert.ok(a.owns.length >= 3);
    assert.match(a.color, /^#[0-9A-Fa-f]{6}$/);
  }
});

// ─── Decision state machine ────────────────────────────────────────────

test("new → approve / reject / done / snooze", () => {
  const row = { status: "new", snoozed_until: null };
  const a = decide(row, "approve", NOW);
  assert.equal(a.ok, true);
  assert.equal(a.patch.status, "approved");
  assert.equal(a.patch.decided_at, iso(NOW));
  assert.match(a.log, /nothing was sent/);
  assert.equal(decide(row, "reject", NOW).patch.status, "rejected");
  assert.equal(decide(row, "done", NOW).patch.status, "done");
  const s = decide(row, "snooze", NOW, { until: NOW + D });
  assert.equal(s.patch.status, "snoozed");
  assert.equal(s.patch.snoozed_until, iso(NOW + D));
});

test("snooze needs a future time, at most ~a year", () => {
  const row = { status: "new", snoozed_until: null };
  assert.equal(decide(row, "snooze", NOW).ok, false);
  assert.equal(decide(row, "snooze", NOW, { until: NOW - 1 }).ok, false);
  assert.equal(decide(row, "snooze", NOW, { until: NOW + 500 * D }).ok, false);
});

test("info keeps the item waiting", () => {
  const r = decide({ status: "new", snoozed_until: null }, "info", NOW);
  assert.equal(r.patch.status, "new");
  assert.equal(r.patch.decided_at, null);
  const s = decide({ status: "snoozed", snoozed_until: iso(NOW + D) }, "info", NOW);
  assert.equal(s.patch.status, "new");
  assert.equal(s.patch.snoozed_until, null);
});

test("invalid transitions are refused; closed items only reopen", () => {
  assert.equal(decide({ status: "rejected", snoozed_until: null }, "approve", NOW).ok, false);
  assert.equal(decide({ status: "done", snoozed_until: null }, "reject", NOW).ok, false);
  assert.equal(decide({ status: "approved", snoozed_until: null }, "approve", NOW).ok, false);
  assert.equal(decide({ status: "approved", snoozed_until: null }, "done", NOW).patch.status, "done");
  const re = decide({ status: "done", snoozed_until: null }, "reopen", NOW);
  assert.deepEqual(re.patch, { status: "new", decided_at: null, snoozed_until: null });
  assert.deepEqual([...allowedActions("rejected")], ["reopen"]);
});

test("waiting: new, or snoozed with the snooze over", () => {
  assert.equal(isWaiting({ status: "new", snoozed_until: null }, NOW), true);
  assert.equal(isWaiting({ status: "snoozed", snoozed_until: iso(NOW + H) }, NOW), false);
  assert.equal(isWaiting({ status: "snoozed", snoozed_until: iso(NOW - H) }, NOW), true);
  assert.equal(isWaiting({ status: "approved", snoozed_until: null }, NOW), false);
});

test("decision queue: needs-you first, then confidence, then newest", () => {
  const rows = [
    { id: "a", status: "new", snoozed_until: null, confidence: 90, needs_you: false, updated_at: iso(NOW) },
    { id: "b", status: "new", snoozed_until: null, confidence: 60, needs_you: true, updated_at: iso(NOW - H) },
    { id: "c", status: "new", snoozed_until: null, confidence: 60, needs_you: true, updated_at: iso(NOW) },
    { id: "d", status: "approved", snoozed_until: null, confidence: 99, needs_you: true, updated_at: iso(NOW) },
    { id: "e", status: "snoozed", snoozed_until: iso(NOW + D), confidence: 99, needs_you: true, updated_at: iso(NOW) },
  ];
  assert.deepEqual(decisionQueue(rows, NOW).map((r) => r.id), ["c", "b", "a"]);
});

test("merge: insert new, update open, skip what the founder closed", () => {
  assert.equal(mergeOp(null).op, "insert");
  assert.equal(mergeOp({ status: "new" }).op, "update");
  assert.equal(mergeOp({ status: "snoozed" }).op, "update");
  assert.equal(mergeOp({ status: "approved" }).op, "update");
  assert.equal(mergeOp({ status: "rejected" }).op, "skip");
  assert.equal(mergeOp({ status: "done" }).op, "skip");
});

test("stale findings: only this agent's waiting items not seen again", () => {
  const stored = [
    { id: "1", agent: "paul", dedupe_key: "k1", status: "new", snoozed_until: null },
    { id: "2", agent: "paul", dedupe_key: "k2", status: "new", snoozed_until: null },
    { id: "3", agent: "paul", dedupe_key: "k3", status: "approved", snoozed_until: null },
    { id: "4", agent: "jake", dedupe_key: "k4", status: "new", snoozed_until: null },
    { id: "5", agent: "paul", dedupe_key: "k5", status: "snoozed", snoozed_until: iso(NOW + D) },
  ];
  assert.deepEqual(staleFindingIds(stored, "paul", new Set(["k1"])), ["2", "5"]);
});

test("inbox tabs and counts", () => {
  const rows = [
    { status: "new", snoozed_until: null, category: "customers", needs_you: true },
    { status: "new", snoozed_until: null, category: "money", needs_you: false },
    { status: "approved", snoozed_until: null, category: "tech", needs_you: true },
    { status: "rejected", snoozed_until: null, category: "tech", needs_you: true },
    { status: "snoozed", snoozed_until: iso(NOW + D), category: "day", needs_you: true },
  ];
  const c = inboxCounts(rows, NOW);
  assert.equal(c.everything, 3);
  assert.equal(c.needs_you, 1); // approved is open but no longer waiting
  assert.equal(c.customers, 1);
  assert.equal(c.money, 1);
  assert.equal(c.tech, 1);
  assert.equal(c.day, 0);
  assert.equal(inInboxTab(rows[3], "everything", NOW), false);
});

test("run grid: 14 days, last run of the day wins", () => {
  const runs = [
    { started_at: iso(NOW - 2 * H), status: "error" },
    { started_at: iso(NOW - 1 * H), status: "ok" },
    { started_at: iso(NOW - D), status: "error" },
    { started_at: iso(NOW - 20 * D), status: "ok" },
    { started_at: "bad", status: "ok" },
  ];
  const g = runGrid(runs, 14, NOW);
  assert.equal(g.length, 14);
  assert.equal(g[13].day, "2026-12-19");
  assert.equal(g[13].status, "ok");
  assert.equal(g[13].runs, 2);
  assert.equal(g[12].status, "error");
  assert.equal(g[0].status, "none");
  assert.equal(schedulerOnline(runs, NOW), true);
  assert.equal(schedulerOnline([{ started_at: iso(NOW - 30 * H), status: "ok" }], NOW), false);
});

// ─── Paul ──────────────────────────────────────────────────────────────

test("paul: fully set-up accounts (number + leads) with no call 3+ days after signup", () => {
  const s = snap({
    accounts: [
      acct({ id: "a", hasNumber: true, hasLeads: true, createdAt: iso(NOW - 4 * D) }),
      acct({ id: "a2", hasNumber: true, hasLeads: false, createdAt: iso(NOW - 4 * D) }), // no leads yet: Jake's
      acct({ id: "b", hasNumber: true, hasLeads: true, createdAt: iso(NOW - 2 * D) }), // too new
      acct({ id: "c", hasNumber: false, createdAt: iso(NOW - 5 * D) }), // Jake's job
      acct({ id: "d", hasNumber: true, createdAt: iso(NOW - 5 * D), lastCallAt: iso(NOW - D) }), // called
      acct({ id: "e", hasNumber: true, createdAt: iso(NOW - 40 * D) }), // too old
      acct({ id: "f", hasNumber: true, createdAt: iso(NOW - 5 * D), status: "canceled", trial: false }), // churned
    ],
  });
  const f = paulRules(s).filter((x) => x.kind === "no_calls_after_signup");
  assert.deepEqual(f.map((x) => x.subjectRef), ["a"]);
  assert.equal(f[0].dedupeKey, "paul:no_calls:a");
  assert.ok(f[0].confidence >= 75 && f[0].confidence <= 100);
  assert.match(f[0].draftMd, /^Hi Jane,/);
});

test("paul: failed-call spike by share or vs the 7-day average", () => {
  const none = paulRules(snap({ calls: { failed24h: 4, total24h: 5, failed7d: 7, total7d: 100 } }));
  assert.equal(none.some((f) => f.kind === "failed_calls_spike"), false); // below the minimum
  const share = paulRules(snap({ calls: { failed24h: 10, total24h: 40, failed7d: 70, total7d: 400 } }));
  assert.equal(share.filter((f) => f.kind === "failed_calls_spike").length, 1);
  const calm = paulRules(snap({ calls: { failed24h: 6, total24h: 100, failed7d: 42, total7d: 700 } }));
  assert.equal(calm.some((f) => f.kind === "failed_calls_spike"), false); // 6% and ≈ average
  const vsAvg = paulRules(snap({ calls: { failed24h: 6, total24h: 100, failed7d: 7, total7d: 700 } }));
  const spike = vsAvg.find((f) => f.kind === "failed_calls_spike");
  assert.ok(spike);
  assert.equal(spike.dedupeKey, "paul:failed_spike:2026-12-19");
});

test("paul: numbers releasing, webhooks, sequences, failed deploy", () => {
  const f = paulRules(
    snap({
      numbersReleasing: [{ userId: "u9", email: "bob@x.io", releaseAt: iso(NOW + 2 * D) }],
      webhookFailures24h: { count: 3, lastError: "timeout", lastAt: iso(NOW - H) },
      stalledSequences: 4,
      deploy: { id: "dpl_1", state: "ERROR", message: "fix", sha: "abc1234", createdAt: NOW, url: null },
    }),
  );
  const kinds = f.map((x) => x.kind).sort();
  assert.deepEqual(kinds, ["deploy_failed", "number_releasing", "stalled_sequences", "webhook_errors"]);
  const rel = f.find((x) => x.kind === "number_releasing");
  assert.equal(rel.dedupeKey, "paul:release:u9:2026-12-21");
  assert.doesNotMatch(rel.draftMd, /telnyx|twilio|whop|stripe/i);
  assert.equal(f.find((x) => x.kind === "webhook_errors").confidence, 85);
  assert.equal(paulRules(snap({ deploy: { id: "d", state: "READY", message: null, sha: null, createdAt: NOW, url: null } })).length, 0);
});

// ─── Jake ──────────────────────────────────────────────────────────────

test("jake: pipeline stage", () => {
  assert.equal(pipelineStage(acct()), "signup");
  assert.equal(pipelineStage(acct({ hasNumber: true })), "number");
  assert.equal(pipelineStage(acct({ hasNumber: true, hasLeads: true })), "leads");
  assert.equal(pipelineStage(acct({ hasLeads: true, placedCall: true })), "first_call");
  assert.equal(pipelineStage(acct({ lastCallAt: iso(NOW) })), "first_call");
  assert.equal(pipelineStage(acct({ connectedCall: true })), "connected");
  assert.equal(pipelineStage(acct({ paying: true })), "paid");
});

test("jake: stuck accounts per stage limit, with a draft", () => {
  const s = snap({
    accounts: [
      acct({ id: "fresh", createdAt: iso(NOW - 12 * H) }), // signup, < 1 day
      acct({ id: "s1", createdAt: iso(NOW - 2 * D) }), // signup > 1 day → stuck
      acct({ id: "n1", createdAt: iso(NOW - 1.5 * D), hasNumber: true }), // number < 2 days
      acct({ id: "l1", createdAt: iso(NOW - 4 * D), hasNumber: true, hasLeads: true }), // leads > 3 → stuck
      acct({ id: "p1", paying: true, trial: false, status: "active", createdAt: iso(NOW - 4 * D) }),
      acct({ id: "old", createdAt: iso(NOW - 60 * D), trial: false, status: null }), // out of pipeline
    ],
  });
  const f = jakeRules(s);
  assert.deepEqual(f.map((x) => x.subjectRef).sort(), ["l1", "s1"]);
  const l1 = f.find((x) => x.subjectRef === "l1");
  assert.equal(l1.dedupeKey, "jake:stuck:l1:leads");
  assert.match(l1.draftMd, /first call/);
  assert.equal(l1.needsYou, true);
  const counts = pipelineCounts(s.accounts, NOW);
  assert.equal(counts.signup, 2);
  assert.equal(counts.number, 1);
  assert.equal(counts.leads, 1);
  assert.equal(counts.paid, 1);
});

test("jake: connected trial ending in 2 days is ready to convert", () => {
  const f = jakeRules(snap({ accounts: [acct({ id: "c1", createdAt: iso(NOW - 3 * D), connectedCall: true, periodEnd: iso(NOW + D) })] }));
  assert.equal(f.length, 1);
  assert.equal(f[0].kind, "trial_ready_to_convert");
  assert.equal(f[0].confidence, 90);
  assert.equal(f[0].dedupeKey, "jake:convert:c1:connected");
});

// ─── Ava ───────────────────────────────────────────────────────────────

test("ava: leads waiting over 15 minutes, blog gap, SEO and stale posts", () => {
  const f = avaRules(
    snap({
      leads: [
        { id: "L1", name: "Sam Lee", email: "sam@co.io", company: "Co", createdAt: iso(NOW - 30 * H), status: "new", intent: "demo", message: "hi" },
        { id: "L2", name: "", email: "x@y.io", company: "", createdAt: iso(NOW - 2 * H), status: "new", intent: "contact", message: "" },
        { id: "L3", name: "Old", email: "o@y.io", company: "", createdAt: iso(NOW - 90 * H), status: "contacted", intent: "contact", message: "" },
      ],
      posts: [
        { slug: "a", title: "A", updated: iso(NOW - 30 * D), issues: ["missing description"] },
        { slug: "b", title: "B", updated: iso(NOW - 200 * D), issues: [] },
      ],
    }),
  );
  const leads = f.filter((x) => x.kind === "lead_waiting");
  assert.deepEqual(leads.map((x) => x.subjectRef), ["L1", "L2"]);
  assert.match(leads[0].draftMd, /^Hi Sam,/);
  const gap = f.find((x) => x.kind === "blog_gap");
  assert.equal(gap.evidence.daysSinceLastPost, 30);
  assert.equal(gap.dedupeKey, "ava:blog_gap:2026-W51");
  assert.equal(f.filter((x) => x.kind === "seo_issues").length, 1);
  assert.deepEqual(f.filter((x) => x.kind === "post_stale").map((x) => x.evidence.slug), ["b"]);
});

test("ava: recent blog → no gap finding; no posts source → nothing", () => {
  const f = avaRules(snap({ posts: [{ slug: "a", title: "A", updated: iso(NOW - 3 * D), issues: [] }] }));
  assert.equal(f.length, 0);
  assert.equal(avaRules(snap({ posts: null, leads: null })).length, 0);
});

// ─── Finn ──────────────────────────────────────────────────────────────

test("finn: churn vs 3% goal and 5% limit", () => {
  const goal = finnRules(snap({ money: { mrr: 1, churnPct: 4, churnBase: 25, cancelledLast30: 1, revenueLastMonth: null, expectedThisMonth: null } }));
  assert.equal(goal.find((x) => x.kind.startsWith("churn")).kind, "churn_over_goal");
  const limit = finnRules(snap({ money: { mrr: 1, churnPct: 8, churnBase: 25, cancelledLast30: 2, revenueLastMonth: null, expectedThisMonth: null } }));
  const c = limit.find((x) => x.kind.startsWith("churn"));
  assert.equal(c.kind, "churn_over_limit");
  assert.equal(c.confidence, 95);
  assert.equal(c.dedupeKey, "finn:churn:2026-12:limit");
  assert.equal(finnRules(snap()).some((x) => x.kind.startsWith("churn")), false);
});

test("finn: failed payments, cancelling, expenses, loss, revenue drop, balance", () => {
  const f = finnRules(
    snap({
      accounts: [
        acct({ id: "f1", failed: true, trial: false, status: "past_due", plan: "Pro" }),
        acct({ id: "c1", paying: true, trial: false, cancelling: true, status: "active", mrr: 49 }),
      ],
      money: { mrr: 500, churnPct: 0, churnBase: 10, cancelledLast30: 0, revenueLastMonth: 1000, expectedThisMonth: 500 },
      expenses: { thisMonth: 800, entered: true },
      balanceUsd: 4,
    }),
  );
  const kinds = f.map((x) => x.kind).sort();
  assert.deepEqual(kinds, ["cancelling", "failed_payment", "low_balance", "negative_profit", "revenue_drop"]);
  assert.match(f.find((x) => x.kind === "failed_payment").draftMd, /billing portal/);
  assert.doesNotMatch(f.find((x) => x.kind === "failed_payment").draftMd, /whop|stripe/i);
  const missing = finnRules(snap({ expenses: { thisMonth: 0, entered: false } }));
  assert.equal(missing.find((x) => x.kind === "expenses_missing").dedupeKey, "finn:expenses:2026-12");
  // Before the 3rd of the month expenses are not nagged.
  const early = finnRules(snap({ now: Date.parse("2026-12-02T10:00:00Z"), expenses: { thisMonth: 0, entered: false } }));
  assert.equal(early.some((x) => x.kind === "expenses_missing"), false);
});

// ─── Mark ──────────────────────────────────────────────────────────────

test("mark: overdue reminders and a daily brief of the others", () => {
  const s = snap({
    reminders: [
      { id: "r1", title: "Call Acme", dueAt: iso(NOW - 3 * H), link: "/customers/u1" },
      { id: "r2", title: "Later", dueAt: iso(NOW + 3 * H), link: null },
    ],
    accounts: [acct({ id: "s1", createdAt: iso(NOW - 2 * D) })],
    balanceUsd: 2,
  });
  const all = runAllRules(s);
  const mark = all.mark;
  assert.deepEqual(mark.filter((x) => x.kind === "overdue_reminder").map((x) => x.evidence.reminderId), ["r1"]);
  const brief = mark.find((x) => x.kind === "daily_brief");
  assert.ok(brief);
  assert.equal(brief.evidence.total, all.paul.length + all.jake.length + all.ava.length + all.finn.length);
  assert.equal(brief.dedupeKey, "mark:brief:2026-12-19");
  assert.equal(markRules(snap(), []).length, 0);
});

test("all findings are well-formed", () => {
  const s = snap({
    accounts: [acct({ id: "s1", createdAt: iso(NOW - 2 * D) }), acct({ id: "f1", failed: true, trial: false, status: "unpaid" })],
    balanceUsd: 1,
    calls: { failed24h: 20, total24h: 30, failed7d: 20, total7d: 300 },
    leads: [{ id: "L1", name: "A", email: "a@b.co", company: "", createdAt: iso(NOW - 2 * D), status: "new", intent: "", message: "" }],
  });
  for (const [agent, list] of Object.entries(runAllRules(s))) {
    const keys = new Set();
    for (const f of list) {
      assert.equal(f.agent, agent);
      assert.ok(f.title.length > 0 && f.title.length < 300);
      assert.ok(f.confidence >= 0 && f.confidence <= 100);
      assert.ok(!keys.has(f.dedupeKey), `duplicate key ${f.dedupeKey}`);
      keys.add(f.dedupeKey);
      assert.ok(["customers", "money", "tech", "marketing", "day"].includes(f.category));
    }
  }
});

test("sources check and first names", () => {
  assert.equal(agentSourcesOk("paul", snap()), true);
  assert.equal(agentSourcesOk("paul", snap({ calls: { failed24h: null, total24h: null, failed7d: null, total7d: null } })), false);
  assert.equal(agentSourcesOk("ava", snap({ posts: null })), false);
  assert.equal(agentSourcesOk("mark", snap({ reminders: null })), false);
  assert.equal(firstNameFromEmail("jane.doe@x.com"), "Jane");
  assert.equal(firstNameFromEmail("j@x.com"), null);
  assert.equal(firstNameFromEmail(null), null);
});

test("explain: evidence spelled out, nothing sent", async () => {
  const { explainFinding } = await import("../lib/logic/agents.ts");
  const t = explainFinding({ agent: "paul", kind: "no_calls_after_signup", evidence: { userId: "u1", hasNumber: true, lastCallAt: null }, confidence: 80, proposal: "Reach out", updated_at: "2026-12-19T12:00:00Z" });
  assert.match(t, /^Paul here/);
  assert.match(t, /- user id: u1/);
  assert.match(t, /- has number: true/);
  assert.doesNotMatch(t, /last call at/);
  assert.match(t, /Nothing has been sent/);
});
