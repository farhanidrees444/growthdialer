import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SUB_AGENTS, HEAD_ORDER, subAgentForKind, subAgentsOf } from "../lib/logic/org.ts";
import { AGENT_IDS } from "../lib/logic/agents.ts";

test("every sub-agent reports to a known head and ids are unique", () => {
  const ids = new Set();
  for (const s of SUB_AGENTS) {
    assert.ok(AGENT_IDS.includes(s.head), s.id);
    assert.ok(!ids.has(s.id), `duplicate ${s.id}`);
    ids.add(s.id);
  }
  for (const h of HEAD_ORDER) assert.ok(subAgentsOf(h).length >= 2, h);
});

test("each finding kind belongs to at most one sub-agent, and every rule kind is owned", () => {
  const seen = new Map();
  for (const s of SUB_AGENTS) for (const k of s.kinds) {
    assert.ok(!seen.has(k), `${k} owned twice`);
    seen.set(k, s.id);
  }
  const rules = readFileSync(new URL("../lib/logic/agent-rules.ts", import.meta.url), "utf8");
  const kinds = [...rules.matchAll(/kind: '([a-z_]+)'/g)].map((m) => m[1]);
  for (const k of kinds) assert.ok(subAgentForKind(k), `rule kind ${k} has no sub-agent`);
});

test("money and first messages always need the founder for customer-facing agents", () => {
  for (const s of SUB_AGENTS.filter((x) => x.head === "jake")) {
    assert.ok(s.needsYou.some((n) => /money|refund/i.test(n)), s.id);
  }
  for (const s of SUB_AGENTS.filter((x) => x.autonomy === "draft")) assert.equal(s.mayDoAlone.length, 0, s.id);
  for (const s of SUB_AGENTS.filter((x) => x.trigger === "event")) assert.ok(s.events?.length, s.id);
});
