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

/**
 * Value of the first `key:` in `scope` — a string literal, or an identifier
 * resolved through a top-level `const NAME = "…"` in the file.
 */
function propValue(src: string, scope: string, key: string): string | null {
  const m = scope.match(new RegExp(`\\b${key}\\s*:\\s*(?:${STR}|([A-Z_][A-Za-z0-9_]*)\\b)`));
  if (!m) return null;
  if (m[3]) return firstString(src, new RegExp(`\\bconst\\s+${m[3]}\\s*(?::\\s*string\\s*)?=\\s*${STR}`));
  const v = (m[2] ?? '').trim();
  return v || null;
}

/** The page title from `export const metadata` (first `title:` value). */
export function extractTitle(src: string): string | null {
  return propValue(src, metadataBlock(src), 'title');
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
  const meta = metadataBlock(src);
  const published = isoDate(propValue(src, meta, 'publishedTime'));
  const modified = isoDate(propValue(src, meta, 'modifiedTime'));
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
  for (const lit of stringLiterals(s, 40)) {
    if (!lit.includes(' ')) continue;
    if (/\b(?:px|text-|bg-|flex|grid|mt-|mb-|rounded|items-|gap-)/.test(lit)) continue; // class names
    texts.push(lit);
  }
  const words = texts
    .join(' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .split(/\s+/)
    .filter((w) => /[A-Za-z0-9]/.test(w));
  return words.length;
}

/**
 * String literal bodies of at least `min` chars, found with a linear scan
 * (no backtracking regex). Template literal `${…}` parts are kept as text.
 */
function stringLiterals(src: string, min: number): string[] {
  const out: string[] = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    if (c !== '"' && c !== "'" && c !== '`') {
      i++;
      continue;
    }
    let j = i + 1;
    let closed = false;
    while (j < n) {
      const d = src[j];
      if (d === '\\') {
        j += 2;
        continue;
      }
      if (d === c) {
        closed = true;
        break;
      }
      if (d === '\n' && c !== '`') break;
      j++;
    }
    if (closed && j - i - 1 >= min) out.push(src.slice(i + 1, j));
    i = closed ? j + 1 : i + 1;
  }
  return out;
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
