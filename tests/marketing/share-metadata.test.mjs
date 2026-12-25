import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  DEFAULT_SHARE_IMAGE,
  SHARE_ORIGIN,
  shareUrlFor,
  withShareMeta,
} from "../../lib/marketing/share-metadata.ts";
import { MARKETING_ORIGIN } from "../../lib/marketing/crawl.ts";

test("share origin matches the one marketing host", () => {
  assert.equal(SHARE_ORIGIN, MARKETING_ORIGIN);
  assert.equal(shareUrlFor("/"), "https://growthdialer.com");
  assert.equal(shareUrlFor("/pricing"), "https://growthdialer.com/pricing");
  assert.equal(shareUrlFor("about"), "https://growthdialer.com/about");
});

test("a bare page gets canonical, og:url, title, description and the default image", () => {
  const m = withShareMeta({ title: "About us", description: "Who we are" }, "/about");
  assert.equal(m.alternates.canonical, "https://growthdialer.com/about");
  assert.equal(m.openGraph.url, "https://growthdialer.com/about");
  assert.equal(m.openGraph.title, "About us");
  assert.equal(m.openGraph.description, "Who we are");
  assert.equal(m.openGraph.siteName, "GrowthDialer");
  assert.deepEqual(m.openGraph.images, [DEFAULT_SHARE_IMAGE]);
  assert.equal(m.twitter.card, "summary_large_image");
  assert.equal(m.twitter.title, "About us");
  assert.deepEqual(m.twitter.images, [DEFAULT_SHARE_IMAGE]);
});

test("the page's canonical is used for og:url when no path is given", () => {
  const m = withShareMeta({ title: "X", alternates: { canonical: "https://growthdialer.com/x" } });
  assert.equal(m.openGraph.url, "https://growthdialer.com/x");
});

test("values the page sets win", () => {
  const img = { url: "/blog/post/cover.png", width: 1200, height: 630, alt: "Cover" };
  const m = withShareMeta({
    title: { absolute: "Long SEO title" },
    description: "SEO description",
    alternates: { canonical: "https://growthdialer.com/blog/post" },
    openGraph: { type: "article", title: "Share title", url: "https://growthdialer.com/blog/post", images: [img] },
    twitter: { title: "Tweet title", images: ["/t.png"] },
  });
  assert.equal(m.title.absolute, "Long SEO title");
  assert.equal(m.openGraph.type, "article");
  assert.equal(m.openGraph.title, "Share title");
  assert.equal(m.openGraph.description, "SEO description");
  assert.deepEqual(m.openGraph.images, [img]);
  assert.equal(m.twitter.title, "Tweet title");
  assert.equal(m.twitter.description, "SEO description");
  assert.deepEqual(m.twitter.images, ["/t.png"]);
});

test("the root layout no longer hands the home canonical to every page", () => {
  const layout = readFileSync("app/layout.tsx", "utf8");
  assert.doesNotMatch(layout, /canonical:/);
});

function pages(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...pages(p));
    else if (name === "page.tsx") out.push(p);
  }
  return out;
}

test("every marketing page with metadata goes through withShareMeta", () => {
  const missing = [];
  for (const file of pages("app/(marketing)")) {
    const src = readFileSync(file, "utf8");
    const hasMeta = /export const metadata|export (async )?function generateMetadata/.test(src);
    if (!hasMeta) continue;
    const wrapped = src.includes("withShareMeta(") || src.includes("buildVsPageMetadata(");
    if (!wrapped) missing.push(file);
  }
  assert.deepEqual(missing, []);
});
