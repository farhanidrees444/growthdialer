import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  MARKETING_ORIGIN,
  ROBOTS_DISALLOW,
  isNoindexHost,
  marketingUrlFor,
} from "../../lib/marketing/crawl.ts";

test("only the apex (and www alias) stay indexable", () => {
  assert.equal(isNoindexHost("growthdialer.com"), false);
  assert.equal(isNoindexHost("GrowthDialer.com:443"), false);
  assert.equal(isNoindexHost("www.growthdialer.com"), false);
  assert.equal(isNoindexHost("localhost:3000"), false);
  assert.equal(isNoindexHost(""), false);
  assert.equal(isNoindexHost(null), false);
  assert.equal(isNoindexHost("app.growthdialer.com"), true);
  assert.equal(isNoindexHost("admin.growthdialer.com"), true);
  assert.equal(isNoindexHost("growthdialer-git-main-farhan.vercel.app"), true);
  // look-alike domains are not ours and not affected
  assert.equal(isNoindexHost("notgrowthdialer.com"), false);
});

test("robots never blocks public marketing pages or the noindexed auth pages", () => {
  const mustStayCrawlable = ["/integrations", "/pricing", "/login", "/signup", "/blog", "/vs/orum"];
  for (const path of mustStayCrawlable) {
    // robots.txt rules are plain path prefixes
    const blocked = ROBOTS_DISALLOW.some((rule) => path.startsWith(rule));
    assert.equal(blocked, false, `${path} is blocked by robots`);
  }
  for (const path of ["/dashboard", "/admin", "/api/leads", "/checkout", "/pricing/success"]) {
    assert.ok(ROBOTS_DISALLOW.some((rule) => path.startsWith(rule)), `${path} should be blocked`);
  }
});

test("marketing URLs always use the marketing origin", () => {
  assert.equal(MARKETING_ORIGIN, "https://growthdialer.com");
  assert.equal(marketingUrlFor("/"), "https://growthdialer.com");
  assert.equal(marketingUrlFor("/pricing"), "https://growthdialer.com/pricing");
});

test("every sitemap path has a real marketing page", () => {
  const src = readFileSync(join(process.cwd(), "lib", "marketing", "sitemap-routes.ts"), "utf8");
  const paths = [...src.matchAll(/path: '([^']+)'/g)].map((m) => m[1]);
  assert.ok(paths.length > 10, "could not read sitemap routes");
  const root = join(process.cwd(), "app", "(marketing)");
  const data = readFileSync(join(process.cwd(), "lib", "marketing", "solutions.ts"), "utf8");
  const solutions = new Set([...data.matchAll(/slug: '([^']+)'/g)].map((m) => m[1]));
  const isDir = (p) => { try { return statSync(p).isDirectory(); } catch { return false; } };
  for (const path of paths) {
    if (path === "/") continue;
    const parts = path.split("/").filter(Boolean);
    const dir = join(root, ...parts);
    const parent = join(root, ...parts.slice(0, -1));
    // The only dynamic pages in this list are the solutions: the slug must be in their data.
    const viaDynamic = parts[0] === "solutions" && isDir(parent) && solutions.has(parts[1]);
    assert.ok(isDir(dir) || viaDynamic, `${path} has no page in app/(marketing)`);
  }
});
