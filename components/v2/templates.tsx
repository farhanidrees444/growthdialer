'use client';

import type { ReactNode } from 'react';

/**
 * Page templates. Every page uses one, so new pages look and behave alike.
 *
 * Dashboard: a main column and a narrower side column. On a desktop the page
 * fills the panel and does not scroll; a block marked `scroll` scrolls inside.
 * On a phone the columns stack and the panel scrolls as usual.
 */
export function Dashboard({ header, top, children, side }: { header: ReactNode; /** A full-width row above the columns, such as the numbers. */ top?: ReactNode; children: ReactNode; side?: ReactNode }) {
  return (
    <div className={top ? 'long' : 'fit'}>
      {header}
      {top}
      <div className={`dash bleed ${side ? 'dash-2' : ''}`}>
        <div className="dash-main bleed-pad">{children}</div>
        {side && <aside className="dash-side">{side}</aside>}
      </div>
    </div>
  );
}

/** A titled block inside a template. `scroll` makes it take the free height and scroll its own content. */
export function Block({ title, note, action, scroll, children }: { title: string; note?: string; action?: ReactNode; scroll?: boolean; children: ReactNode }) {
  return (
    <section className={`block ${scroll ? 'block-scroll' : ''}`}>
      <div className="block-head"><h2>{title}{note && <span className="mute">{note}</span>}</h2>{action}</div>
      <div className={scroll ? 'block-body' : undefined}>{children}</div>
    </section>
  );
}

/** What an empty block says: the next step, and the button for it. */
export function NextStep({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="next-step">
      <span>{text}</span>
      {children}
    </div>
  );
}

/**
 * List: a toolbar, rows that scroll inside the page, and a footer for paging or bulk actions.
 * On a desktop only the rows scroll. Rows are grid lines with hairlines, never cards.
 */
export function ListPage({ header, toolbar, footer, children }: { header: ReactNode; toolbar?: ReactNode; footer?: ReactNode; children: ReactNode }) {
  return (
    <div className="fit">
      {header}
      {toolbar && <div className="list-tools">{toolbar}</div>}
      <div className="list-scroll bleed">{children}</div>
      {footer && <div className="list-foot bleed bleed-pad">{footer}</div>}
    </div>
  );
}
