#!/usr/bin/env node
/**
 * Copies build-time facts from the product repo (the parent folder) into
 * generated/repo-data.json, which the console imports:
 *
 *   - feature status board   ← ../lib/marketing/feature-status.ts (FEATURES)
 *   - blog post sources      ← ../app/(marketing)/blog/<slug>/page.tsx
 *   - compare page count     ← ../app/(marketing)/compare/*
 *   - sitemap paths          ← ../lib/marketing/sitemap-routes.ts
 *   - pSEO competitor slugs  ← ../lib/marketing/pseo-competitors.ts
 *   - plan prices            ← ../lib/billing/catalog.ts (BILLING_CATALOG)
 *   - trial length           ← ../lib/marketing/plan-pricing.ts (TRIAL_DAYS)
 *
 * Runs on postinstall, predev and prebuild. On Vercel the repo is cloned in
 * full, so the parent folder is readable from the admin-console root
 * directory. If it is not (sources outside the root directory excluded), the
 * file is still written with `available: false` and the console shows an
 * empty state instead of failing the build.
 *
 * Plain .mjs with regex parsing on purpose: it must run on any Node version
 * without TypeScript support. The SEO checks on the blog sources run at
 * request time in lib/logic/content.ts (unit tested).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, '..');
const repoRoot = path.resolve(appRoot, '..');
const outDir = path.join(appRoot, 'generated');
const outFile = path.join(outDir, 'repo-data.json');

const MAX_POST_BYTES = 200_000;

function read(rel) {
  try {
    return readFileSync(path.join(repoRoot, rel), 'utf8');
  } catch {
    return null;
  }
}

function dirs(rel) {
  try {
    return readdirSync(path.join(repoRoot, rel), { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith('[') && !d.name.startsWith('_'))
      .map((d) => d.name)
      .sort();
  } catch {
    return null;
  }
}

function parseFeatures(src) {
  if (!src) return null;
  const start = src.indexOf('export const FEATURES');
  if (start < 0) return null;
  const block = src.slice(start, src.indexOf('} as const', start) + 1 || undefined);
  const re = /(\w+)\s*:\s*\{\s*name\s*:\s*(['"`])((?:(?!\2).)*)\2\s*,\s*status\s*:\s*['"`](live|beta|dev|roadmap)['"`]\s*\}/g;
  const out = [];
  let m;
  while ((m = re.exec(block))) out.push({ id: m[1], name: m[3], status: m[4] });
  return out.length ? out : null;
}

function parseAll(src, key) {
  if (!src) return null;
  const re = new RegExp(`\\b${key}\\s*:\\s*['"\`]([^'"\`]+)['"\`]`, 'g');
  const out = [];
  let m;
  while ((m = re.exec(src))) out.push(m[1]);
  return out;
}

function parsePrices(src) {
  if (!src) return null;
  const re = /(\w+)\s*:\s*\{\s*name\s*:\s*["'`]([^"'`]+)["'`]\s*,\s*monthly\s*:\s*([\d.]+)\s*,\s*annual\s*:\s*([\d.]+)\s*,\s*annualBilled\s*:\s*([\d.]+)/g;
  const out = {};
  let m;
  while ((m = re.exec(src))) out[m[1]] = { name: m[2], monthly: Number(m[3]), annualBilled: Number(m[5]) };
  return Object.keys(out).length ? out : null;
}

const blogRel = path.join('app', '(marketing)', 'blog');
const blogSlugs = dirs(blogRel);
const posts = blogSlugs
  ? blogSlugs
      .map((slug) => {
        const dir = path.join(blogRel, slug);
        const source = read(path.join(dir, 'page.tsx'));
        if (source == null) return null;
        const coLocatedOgImage = ['opengraph-image.tsx', 'opengraph-image.png', 'opengraph-image.jpg'].some((f) =>
          existsSync(path.join(repoRoot, dir, f)),
        );
        return { slug, coLocatedOgImage, source: source.slice(0, MAX_POST_BYTES) };
      })
      .filter(Boolean)
  : null;

const features = parseFeatures(read(path.join('lib', 'marketing', 'feature-status.ts')));
const comparePages = dirs(path.join('app', '(marketing)', 'compare'));
const sitemapPaths = parseAll(read(path.join('lib', 'marketing', 'sitemap-routes.ts')), 'path');
const competitorSlugs = parseAll(read(path.join('lib', 'marketing', 'pseo-competitors.ts')), 'slug');

const prices = parsePrices(read(path.join('lib', 'billing', 'catalog.ts')));

const trialMatch = (read(path.join('lib', 'marketing', 'plan-pricing.ts')) ?? '').match(/TRIAL_DAYS\s*=\s*(\d+)/);
const trialDays = trialMatch ? Number(trialMatch[1]) : null;

const data = {
  generatedAt: new Date().toISOString(),
  available: Boolean(features || posts),
  features,
  posts,
  comparePages,
  sitemapPaths,
  competitorSlugs,
  prices,
  trialDays,
};

mkdirSync(outDir, { recursive: true });
writeFileSync(outFile, JSON.stringify(data));
console.log(
  `[sync-repo-data] features=${features?.length ?? 'n/a'} posts=${posts?.length ?? 'n/a'} compare=${comparePages?.length ?? 'n/a'} sitemap=${sitemapPaths?.length ?? 'n/a'} plans=${prices ? Object.keys(prices).join(',') : 'n/a'}`,
);
