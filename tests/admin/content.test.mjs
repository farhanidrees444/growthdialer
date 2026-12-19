import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { auditPageSource, contentIssues, extractDates, extractTitle, wordCount } from "../../lib/admin/content.ts";

const SAMPLE = `import { Metadata } from "next";
export const metadata: Metadata = {
  title: "Parallel dialing, explained",
  description: "How it works.",
  alternates: { canonical: "https://growthdialer.com/blog/x" },
  openGraph: {
    title: "OG title",
    publishedTime: "2026-04-09T00:00:00Z",
    modifiedTime: "2026-05-01T00:00:00Z",
    images: [{ url: "/og.png" }],
  },
};
export default function Page() {
  return (
    <article className="mx-auto max-w-3xl px-4">
      <h1>Parallel dialing</h1>
      <p>Call three numbers at once and talk to whoever answers first.</p>
      {/* a comment that should not count */}
      <Faq items={[{ q: "Is it legal?", a: "Yes, when you follow the consent rules for your region and use a compliant setup." }]} />
    </article>
  );
}`;

test("extracts title, dates and checks from metadata", () => {
  assert.equal(extractTitle(SAMPLE), "Parallel dialing, explained");
  assert.deepEqual(extractDates(SAMPLE), { published: "2026-04-09T00:00:00.000Z", updated: "2026-05-01T00:00:00.000Z" });
  const a = auditPageSource(SAMPLE);
  assert.equal(a.hasCanonical, true);
  assert.equal(a.hasOgImage, true);
  assert.equal(a.hasDescription, true);
  assert.ok(a.words >= 25 && a.words <= 40, `word count ${a.words}`);
});

test("flags missing canonical, og image and thin posts", () => {
  const bare = `export const metadata = { title: "T" };\nexport default function P() { return (<p>Short post here.</p>); }`;
  const a = auditPageSource(bare);
  assert.deepEqual(contentIssues(a), ["no description", "no canonical", "no og:image", "no date", "thin (<600 words)"]);
  assert.equal(auditPageSource(bare, { coLocatedOgImage: true }).hasOgImage, true);
  assert.equal(wordCount(""), 0);
});

test("real blog sources parse", () => {
  const dir = new URL("../../app/(marketing)/blog/", import.meta.url);
  const slugs = readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith("["))
    .map((d) => d.name);
  assert.ok(slugs.length > 0);
  for (const slug of slugs) {
    const src = readFileSync(new URL(`${slug}/page.tsx`, dir), "utf8");
    const a = auditPageSource(src);
    assert.ok(a.title, `${slug} has a title`);
    assert.ok(a.words > 300, `${slug} word count ${a.words}`);
  }
});
