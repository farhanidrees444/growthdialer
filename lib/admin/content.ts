/**
 * Static checks on marketing page source files (blog posts) for the admin
 * Content section. Works on the .tsx source text; no rendering.
 *
 * Pure logic (no imports, no I/O) so it runs under
 * `node --experimental-strip-types --test`.
 */

export interface ContentAudit {
  title: string | null;
  /** ISO date from metadata (modifiedTime, else publishedTime), or null. */
  updated: string | null;
  published: string | null;
  words: number;
  hasDescription: boolean;
  hasCanonical: boolean;
  /** openGraph.images in metadata, or a co-located opengraph-image file. */
  hasOgImage: boolean;
}

function firstString(src: string, pattern: RegExp): string | null {
  const m = src.match(pattern);
  if (!m) return null;
  const v = (m[2] ?? m[1] ?? '').trim();
  return v || null;
}

const STR = `(["'\`])((?:(?!\\1)[^\\\\]|\\\\.)*)\\1`;

/** The page title from `export const metadata` (first `title:` string). */
export function extractTitle(src: string): string | null {
  const meta = metadataBlock(src);
  return firstString(meta, new RegExp(`\\btitle\\s*:\\s*${STR}`));
}

/** Slice of the source from `metadata` / `generateMetadata` on (falls back to the whole file). */
function metadataBlock(src: string): string {
  const i = src.search(/export\s+(const\s+metadata|async\s+function\s+generateMetadata|function\s+generateMetadata)/);
  return i >= 0 ? src.slice(i, i + 6000) : src;
}

function isoDate(v: string | null): string | null {
  if (!v) return null;
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

export function extractDates(src: string): { published: string | null; updated: string | null } {
  const published = isoDate(firstString(src, new RegExp(`\\bpublishedTime\\s*:\\s*${STR}`)));
  const modified = isoDate(firstString(src, new RegExp(`\\bmodifiedTime\\s*:\\s*${STR}`)));
  return { published, updated: modified ?? published };
}

/**
 * Approximate reader-visible word count of a TSX page: drops imports,
 * the metadata export, JSX tags/attributes, braces expressions and
 * comments, then counts words in what is left of text between tags plus
 * string literals inside JSX expressions (common for article bodies).
 */
export function wordCount(src: string): number {
  let s = src;
  s = s.replace(/\/\*[\s\S]*?\*\//g, ' ');
  s = s.replace(/^\s*\/\/.*$/gm, ' ');
  s = s.replace(/^\s*import[\s\S]*?;\s*$/gm, ' ');
  // Keep only what is inside the default export's JSX (from the first `return (`).
  const ret = s.search(/return\s*\(/);
  if (ret >= 0) s = s.slice(ret);
  // Text between JSX tags.
  const texts: string[] = [];
  const between = />([^<>{}]+)</g;
  let m: RegExpExecArray | null;
  while ((m = between.exec(s))) texts.push(m[1]);
  // Long string literals (data arrays rendered as paragraphs, FAQ answers).
  const strings = /(["'`])((?:(?!\1)[^\\]|\\.){40,})\1/g;
  while ((m = strings.exec(s))) {
    if (/^[\w-]+(\s[\w-]+)*$/.test(m[2]) && !m[2].includes(' ')) continue;
    if (/^(?:[a-z0-9:/[\].-]+\s*)+$/i.test(m[2]) && /\b(?:px|text-|bg-|flex|grid|mt-|mb-|rounded)/.test(m[2])) continue;
    texts.push(m[2]);
  }
  const words = texts
    .join(' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .split(/\s+/)
    .filter((w) => /[A-Za-z0-9]/.test(w));
  return words.length;
}

export function auditPageSource(src: string, opts: { coLocatedOgImage?: boolean } = {}): ContentAudit {
  const meta = metadataBlock(src);
  const { published, updated } = extractDates(src);
  return {
    title: extractTitle(src),
    updated,
    published,
    words: wordCount(src),
    hasDescription: /\bdescription\s*:/.test(meta),
    hasCanonical: /\bcanonical\s*:/.test(meta),
    hasOgImage: Boolean(opts.coLocatedOgImage) || /openGraph\s*:\s*\{[\s\S]{0,1500}?\bimages\s*:/.test(meta),
  };
}

/** Problems worth flagging on one post. */
export function contentIssues(a: ContentAudit): string[] {
  const out: string[] = [];
  if (!a.title) out.push('no title');
  if (!a.hasDescription) out.push('no description');
  if (!a.hasCanonical) out.push('no canonical');
  if (!a.hasOgImage) out.push('no og:image');
  if (!a.updated) out.push('no date');
  if (a.words > 0 && a.words < 600) out.push('thin (<600 words)');
  return out;
}
