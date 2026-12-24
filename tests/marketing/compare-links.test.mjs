import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("../../", import.meta.url).pathname;
const read = (p) => readFileSync(join(ROOT, p), "utf8");

/** Slugs in the competitor catalog (served at /vs/<slug>). */
function catalogSlugs() {
  const src = read("lib/marketing/pseo-competitors.ts");
  return new Set([...src.matchAll(/^\s{4}slug: '([a-z0-9-]+)'/gm)].map((m) => m[1]));
}

function sourceFiles(dir, out = []) {
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = join(dir, name);
    const st = statSync(join(ROOT, rel));
    if (st.isDirectory()) {
      if (name === "node_modules" || name.startsWith(".")) continue;
      sourceFiles(rel, out);
    } else if (/\.(tsx?|mdx?)$/.test(name)) {
      out.push(rel);
    }
  }
  return out;
}

const FILES = ["app", "components", "lib"].flatMap((d) => sourceFiles(d));

test("no link points at the retired /compare/vs-<slug> pages", () => {
  const offenders = [];
  for (const f of FILES) {
    const src = read(f);
    for (const m of src.matchAll(/['"`]\/compare\/vs-[^'"`]*['"`]/g)) offenders.push(`${f}: ${m[0]}`);
  }
  assert.deepEqual(offenders, []);
});

test("every /vs/<slug> link has a page in the competitor catalog", () => {
  const slugs = catalogSlugs();
  assert.ok(slugs.size >= 20, `expected the full catalog, got ${slugs.size}`);
  const broken = [];
  for (const f of FILES) {
    const src = read(f);
    for (const m of src.matchAll(/['"`]\/vs\/([a-z0-9-]+)['"`]/g)) {
      if (!slugs.has(m[1])) broken.push(`${f}: /vs/${m[1]}`);
    }
  }
  assert.deepEqual(broken, []);
});

test("old comparison URLs redirect permanently to the one canonical URL", () => {
  const cfg = read("next.config.ts");
  assert.match(cfg, /source: "\/compare\/vs-:slug", destination: "\/vs\/:slug", permanent: true/);
  assert.deepEqual(readdirSync(join(ROOT, "app/(marketing)/compare")).filter((d) => d.startsWith("vs-")), []);
});

test("hub pages exist, are in the sitemap and in the navigation", () => {
  assert.ok(existsSync(join(ROOT, "app/(marketing)/compare/page.tsx")));
  assert.ok(existsSync(join(ROOT, "app/(marketing)/solutions/page.tsx")));
  const routes = read("lib/marketing/sitemap-routes.ts");
  assert.match(routes, /path: '\/compare'/);
  assert.match(routes, /path: '\/solutions'/);
  assert.doesNotMatch(routes, /\/compare\/vs-/);
  const nav = read("lib/marketing/navigation.ts");
  assert.match(nav, /label: 'Solutions',\s*href: '\/solutions'/);
  assert.match(nav, /href: '\/compare'/);
});

test("every static sitemap route has a page", () => {
  const routes = read("lib/marketing/sitemap-routes.ts");
  const paths = [...routes.matchAll(/path: '([^']+)'/g)].map((m) => m[1]);
  const missing = [];
  for (const p of paths) {
    if (p === "/") continue;
    const direct = join(ROOT, "app/(marketing)", p, "page.tsx");
    const solution = p.startsWith("/solutions/") && existsSync(join(ROOT, "app/(marketing)/solutions/[slug]/page.tsx"));
    if (!existsSync(direct) && !solution) missing.push(p);
  }
  assert.deepEqual(missing, []);
});
