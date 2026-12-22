'use client';

import type { ReactNode } from 'react';

/**
 * Page templates. Every page uses one, so new pages look and behave alike.
 *
 * Dashboard: a main column and a narrower side column. On a desktop the page
 * fills the panel and does not scroll; a block marked `scroll` scrolls inside.
 * On a phone the columns stack and the panel scrolls as usual.
 */
export function Dashboard({ header, children, side }: { header: ReactNode; children: ReactNode; side?: ReactNode }) {
  return (
    <div className="fit">
      {header}
      <div className={`dash bleed ${side ? 'dash-2' : ''}`}>
        <div className="dash-main bleed-pad">{children}</div>
        {side && <aside className="dash-side">{side}</aside>}
      </div>
    </div>
  );
}

/** A titled block inside a template. `scroll` makes it take the free height and scroll its own content. */
export function Block({ title, action, scroll, children }: { title: string; action?: ReactNode; scroll?: boolean; children: ReactNode }) {
  return (
    <section className={`block ${scroll ? 'block-scroll' : ''}`}>
      <div className="block-head"><h2>{title}</h2>{action}</div>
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
