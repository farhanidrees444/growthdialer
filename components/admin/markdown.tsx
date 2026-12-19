import { Fragment, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * Minimal, safe Markdown → React for KB documents (headings, lists, task
 * lists, quotes, fenced code, tables-as-text, bold/italic/code/links).
 * Builds elements only — never injects HTML.
 */

function safeHref(href: string): string | null {
  const h = href.trim();
  if (h.startsWith('/') || h.startsWith('#')) return h;
  try {
    const u = new URL(h);
    return ['http:', 'https:', 'mailto:'].includes(u.protocol) ? u.toString() : null;
  } catch {
    return null;
  }
}

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*|_[^_\s][^_]*_)|(\[[^\]]+\]\([^)\s]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    const k = `${keyBase}-${i++}`;
    if (m[1]) out.push(<code key={k} className="rounded bg-gd-sunken px-1 py-0.5 font-mono text-[0.9em] text-gd-fg">{tok.slice(1, -1)}</code>);
    else if (m[2]) out.push(<strong key={k} className="font-semibold text-gd-fg">{tok.slice(2, -2)}</strong>);
    else if (m[3]) out.push(<em key={k}>{tok.slice(1, -1)}</em>);
    else if (m[4]) {
      const lm = tok.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      const href = lm ? safeHref(lm[2]) : null;
      out.push(
        href ? (
          <a key={k} href={href} className="text-gd-accent-text underline underline-offset-2" target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer">
            {lm![1]}
          </a>
        ) : (
          tok
        ),
      );
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ source, className }: { source: string; className?: string }) {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];
    const k = `b${key++}`;

    if (/^```/.test(line)) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) code.push(lines[i++]);
      i++;
      blocks.push(
        <pre key={k} className="overflow-x-auto rounded-gd-md border border-gd-line bg-gd-sunken p-3 font-mono text-[12.5px] text-gd-fg">
          {code.join('\n')}
        </pre>,
      );
      continue;
    }

    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const level = h[1].length;
      const cls = ['', 'text-[20px] font-semibold', 'text-[16.5px] font-semibold', 'text-[14.5px] font-semibold', 'text-[13.5px] font-semibold'][level];
      const Tag = (['h1', 'h1', 'h2', 'h3', 'h4'] as const)[level];
      blocks.push(<Tag key={k} className={cn('font-display tracking-[-0.01em] text-gd-fg', cls)}>{inline(h[2], k)}</Tag>);
      i++;
      continue;
    }

    if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: ReactNode[] = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
        const raw = lines[i].replace(/^\s*([-*]|\d+\.)\s+/, '');
        const task = raw.match(/^\[([ xX])\]\s*(.*)$/);
        items.push(
          <li key={`${k}-${items.length}`} className={cn(task && 'flex list-none items-start gap-2 -ml-5')}>
            {task ? (
              <>
                <span
                  aria-hidden
                  className={cn(
                    'mt-[3px] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[4px] border text-[9px] leading-none',
                    task[1] === ' ' ? 'border-gd-line-strong' : 'border-gd-accent bg-gd-accent text-gd-accent-fg',
                  )}
                >
                  {task[1] === ' ' ? '' : '✓'}
                </span>
                <span className={cn(task[1] !== ' ' && 'text-gd-fg-subtle line-through')}>
                  <span className="sr-only">{task[1] === ' ' ? 'To do: ' : 'Done: '}</span>
                  {inline(task[2], `${k}-${items.length}`)}
                </span>
              </>
            ) : (
              inline(raw, `${k}-${items.length}`)
            )}
          </li>,
        );
        i++;
      }
      const ListTag = ordered ? 'ol' : 'ul';
      blocks.push(
        <ListTag key={k} className={cn('space-y-1 pl-5', ordered ? 'list-decimal' : 'list-disc')}>
          {items}
        </ListTag>,
      );
      continue;
    }

    if (/^>\s?/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) quote.push(lines[i++].replace(/^>\s?/, ''));
      blocks.push(
        <blockquote key={k} className="border-l-2 border-gd-accent-line pl-3 text-gd-fg-muted">
          {inline(quote.join(' '), k)}
        </blockquote>,
      );
      continue;
    }

    if (/^\s*(---|\*\*\*)\s*$/.test(line)) {
      blocks.push(<hr key={k} className="border-gd-line" />);
      i++;
      continue;
    }

    if (!line.trim()) {
      i++;
      continue;
    }

    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4}\s|```|>\s?|\s*([-*]|\d+\.)\s+)/.test(lines[i])
    ) {
      para.push(lines[i++]);
    }
    blocks.push(
      <p key={k}>
        {para.map((p, j) => (
          <Fragment key={j}>
            {j > 0 && <br />}
            {inline(p, `${k}-${j}`)}
          </Fragment>
        ))}
      </p>,
    );
  }

  return <div className={cn('space-y-3 text-[13.5px] leading-relaxed text-gd-fg-muted', className)}>{blocks}</div>;
}
