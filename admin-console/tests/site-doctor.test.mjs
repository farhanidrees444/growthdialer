import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlIssues, siteDoctorRules } from "../lib/logic/site-doctor.ts";

const GOOD = `<html><head><title>GrowthDialer pricing</title><meta name="description" content="Plans per seat"><link rel="canonical" href="https://growthdialer.com/pricing"><meta property="og:image" content="/og.png"></head><body><h1>Pricing</h1></body></html>`;

test("htmlIssues: clean page has none; broken basics are named", () => {
  assert.deepEqual(htmlIssues(GOOD), []);
  const bad = htmlIssues(`<html><head><meta name="robots" content="noindex"></head><body></body></html>`);
  for (const k of ["missing <title>", "missing meta description", "missing canonical link", "page is set to noindex", "missing share image (og:image)", "no <h1> heading"]) {
    assert.ok(bad.includes(k), k);
  }
});

test("siteDoctorRules: down, missing, slow and SEO findings; null crawl gives nothing", () => {
  const now = Date.UTC(2026, 11, 20);
  const f = siteDoctorRules([
    { url: "https://growthdialer.com/", area: "site", status: 200, ms: 300, issues: [] },
    { url: "https://growthdialer.com/x", area: "site", status: 404, ms: 100, issues: [] },
    { url: "https://app.growthdialer.com/login", area: "app", status: 0, ms: 10000, issues: [], error: "timeout" },
    { url: "https://growthdialer.com/slow", area: "site", status: 200, ms: 4200, issues: ["page is set to noindex"] },
  ], now);
  assert.equal(f.filter((x) => x.kind === "page_broken").length, 2);
  assert.equal(f.find((x) => x.subjectRef.endsWith("/login")).confidence, 95);
  assert.equal(f.filter((x) => x.kind === "page_slow").length, 1);
  const seo = f.find((x) => x.kind === "page_seo");
  assert.equal(seo.needsYou, true);
  assert.equal(new Set(f.map((x) => x.dedupeKey)).size, f.length);
  assert.deepEqual(siteDoctorRules(null, now), []);
});
