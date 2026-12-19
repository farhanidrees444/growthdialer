import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ENV_CHECKS,
  checkEnv,
  countBy,
  isLeadStatus,
  leadSourceLabel,
  parseMonth,
  parseUsd,
  referrerHost,
  safeLink,
  slugify,
  uniqueSlug,
} from "../lib/logic/helpers.ts";
import { activeSection } from "../lib/logic/sections.ts";
import { buildPills, sortPills } from "../lib/logic/pills.ts";

test("env checklist reports names only and honours alternatives", () => {
  const res = checkEnv({ SUPABASE_SECRET_KEY: "secret", RESEND_API_KEY: "  ", GEMINI_API_KEY: "x" });
  const svc = res.find((r) => r.name === "SUPABASE_SERVICE_ROLE_KEY");
  assert.equal(svc.set, true);
  assert.equal(svc.setAs, "SUPABASE_SECRET_KEY");
  assert.equal(res.find((r) => r.name === "RESEND_API_KEY").set, false);
  assert.equal(res.find((r) => r.name === "GROQ_API_KEY").setAs, "GEMINI_API_KEY");
  assert.ok(!JSON.stringify(res).includes("secret"), "values must never be copied into the result");
  for (const name of ["RESEND_API_KEY", "NEXT_PUBLIC_POSTHOG_KEY", "LEADS_NOTIFY_EMAIL"]) {
    assert.ok(ENV_CHECKS.some((c) => c.name === name), `${name} is on the checklist`);
  }
});

test("slugs", () => {
  assert.equal(slugify("Pricing facts — 2027!"), "pricing-facts-2027");
  assert.equal(slugify("  Café   FAQ "), "cafe-faq");
  assert.equal(slugify("***"), "untitled");
  assert.equal(slugify("a".repeat(200), 10), "aaaaaaaaaa");
  assert.equal(uniqueSlug("faq", ["faq", "faq-2"]), "faq-3");
  assert.equal(uniqueSlug("faq", []), "faq");
  assert.equal(uniqueSlug("abcdefghij", ["abcdefghij"], 10), "abcdefgh-2");
});

test("lead status and source labels", () => {
  assert.ok(isLeadStatus("won"));
  assert.ok(isLeadStatus("lost"));
  assert.ok(!isLeadStatus("closed"));
  assert.equal(leadSourceLabel({ utm_source: "Google", utm_medium: "CPC" }), "google / cpc");
  assert.equal(leadSourceLabel({ utm_source: "linkedin" }), "linkedin");
  assert.equal(leadSourceLabel({ referrer: "https://www.reddit.com/r/sales" }), "reddit.com (referral)");
  assert.equal(leadSourceLabel({ referrer: "https://growthdialer.com/pricing" }), "direct");
  assert.equal(leadSourceLabel({ referrer: "https://app.growthdialer.com/x" }), "direct");
  assert.equal(leadSourceLabel({}), "direct");
  assert.equal(referrerHost("not a url"), null);
  assert.deepEqual(countBy(["b", "a", "b"], (x) => x), [
    { label: "b", count: 2 },
    { label: "a", count: 1 },
  ]);
});

test("input parsing: links, money, months", () => {
  assert.equal(safeLink("/admin/customers/1"), "/admin/customers/1");
  assert.equal(safeLink("//evil.com"), null);
  assert.equal(safeLink("javascript:alert(1)"), null);
  assert.equal(safeLink("https://cal.com/x"), "https://cal.com/x");
  assert.equal(safeLink(""), null);
  assert.equal(parseUsd("$1,234.567"), 1234.57);
  assert.equal(parseUsd("-5"), null);
  assert.equal(parseUsd("abc"), null);
  assert.equal(parseMonth("2026-12"), "2026-12-01");
  assert.equal(parseMonth("2026-12-19"), "2026-12-01");
  assert.equal(parseMonth("2026-13"), null);
  assert.equal(parseMonth("12/2026"), null);
});

test("console env checklist reports names only", async () => {
  const { CONSOLE_ENV_CHECKS, checkEnv: check } = await import("../lib/logic/helpers.ts");
  const res = check({ ADMIN_SESSION_SECRET: "x".repeat(40), NEXT_PUBLIC_SUPABASE_URL: "https://db", SUPABASE_SERVICE_ROLE_KEY: " " }, CONSOLE_ENV_CHECKS);
  const by = Object.fromEntries(res.map((r) => [r.name, r]));
  assert.equal(by.ADMIN_SESSION_SECRET.set, true);
  assert.equal(by.SUPABASE_URL.setAs, "NEXT_PUBLIC_SUPABASE_URL");
  assert.equal(by.SUPABASE_SERVICE_ROLE_KEY.set, false, "blank counts as unset");
  assert.ok(!JSON.stringify(res).includes("xxxx"), "values never returned");
});

test("active nav section", () => {
  assert.equal(activeSection("/overview"), "/overview");
  assert.equal(activeSection("/customers/abc"), "/customers");
  assert.equal(activeSection("/"), "/overview");
  assert.equal(activeSection("/knowledge/new"), "/knowledge");
  assert.equal(activeSection("/customersx"), "/overview");
});

test("status pills: tones, unknowns and order", () => {
  const pills = buildPills({
    churnPct: 4,
    churnLimitPct: 5,
    churnGoalPct: 3,
    failedPayments: 2,
    balanceUsd: 50,
    balanceAlertUsd: 10,
    weakFunnelSteps: 0,
    numbersReleasingSoon: null,
    overdueReminders: 0,
    newLeads: 1,
  });
  const tone = Object.fromEntries(pills.map((p) => [p.key, p.tone]));
  assert.deepEqual(tone, { churn: "warn", failed: "bad", balance: "ok", funnel: "ok", numbers: "unknown", leads: "warn", reminders: "ok" });
  assert.ok(pills.every((p) => p.href.startsWith("/") && !p.href.startsWith("/admin")), "internal links are console paths");
  assert.deepEqual(sortPills(pills).map((p) => p.key), ["failed", "churn", "leads", "balance", "funnel", "reminders", "numbers"]);
  const over = buildPills({ churnPct: 6, churnLimitPct: 5, churnGoalPct: 3, failedPayments: 0, balanceUsd: 5, balanceAlertUsd: 10, weakFunnelSteps: null, numbersReleasingSoon: 0, overdueReminders: null, newLeads: null });
  assert.equal(over.find((p) => p.key === "churn").tone, "bad");
  assert.equal(over.find((p) => p.key === "balance").value, "$5");
});

test("optional product-health pills appear only when given", () => {
  const base = { churnPct: 1, churnLimitPct: 5, churnGoalPct: 3, failedPayments: 0, balanceUsd: 50, balanceAlertUsd: 10, weakFunnelSteps: 0, numbersReleasingSoon: 0, overdueReminders: 0, newLeads: 0 };
  const keys = (p) => p.map((x) => x.key);
  assert.equal(keys(buildPills(base)).includes("sequences"), false);
  const p = buildPills({ ...base, stalledSequences: 3, webhookErrors24h: 0, smsFailurePct: 9.5, failedCalls24h: 2, agentSuggestions: null });
  const by = Object.fromEntries(p.map((x) => [x.key, x]));
  assert.equal(by.sequences.tone, "warn");
  assert.equal(by.webhooks.tone, "ok");
  assert.equal(by["sms-fail"].tone, "bad");
  assert.equal(by["sms-fail"].value, "9.5%");
  assert.equal(by["failed-calls"].tone, "warn");
  assert.equal(by.agents.tone, "unknown");
  assert.equal(by.agents.href, "/decide");
  assert.equal(sortPills(p)[0].key, "sms-fail");
});

test("top nav: active menu by path prefix", async () => {
  const { activeMenu, NAV_MENUS } = await import("../lib/logic/sections.ts");
  assert.equal(activeMenu("/customers/abc"), "Delivery");
  assert.equal(activeMenu("/team/paul"), "AI Team");
  assert.equal(activeMenu("/decide"), "AI Team");
  assert.equal(activeMenu("/updates"), "Stats");
  assert.equal(activeMenu("/security"), "Management");
  assert.equal(activeMenu("/nope"), null);
  assert.equal(NAV_MENUS.length, 12);
  for (const m of NAV_MENUS) for (const i of m.items ?? []) assert.ok(i.href.startsWith("/"));
});
