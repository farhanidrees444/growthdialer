import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, ChevronDown } from 'lucide-react';
import '@/app/(marketing)/home.css';
import './site.css';
import { Navbar, Footer } from '@/components/marketing/v2/Chrome';
import { BreadcrumbJsonLd } from '@/components/marketing/v2/BreadcrumbJsonLd';
import { APP_SIGNUP } from '@/lib/marketing/navigation';
import { TRIAL_DAYS } from '@/lib/marketing/plan-pricing';
import { TRIAL_MINUTES } from '@/lib/v2/trial';

/** The frame and the parts every public page is made of. The look comes from the home page (home.css). */

export type Crumb = { name: string; path: string };
type Action = { label: string; href: string };

export const TRIAL_LINE = `${TRIAL_DAYS} days and ${TRIAL_MINUTES} minutes of calls. No credit card.`;

export function Site({ children }: { children: ReactNode }) {
  return (
    <div className="theme-marketing gd-home">
      <Navbar tone="onBrand" />
      <main>{children}</main>
      <Footer />
    </div>
  );
}

export function TrialButton({ kind = 'brand', label = 'Start free trial' }: { kind?: 'brand' | 'white'; label?: string }) {
  return <a href={APP_SIGNUP} className="gd-btn" data-kind={kind}>{label}<ArrowRight size={18} aria-hidden="true" /></a>;
}

/** Top of a page. `trail` ends with the page itself; it draws the path and tells search engines. */
export function Top({ title, lede, visual, trail, cta = true, second, fine, stage, children }: {
  title: ReactNode; lede?: ReactNode; visual?: ReactNode; trail?: Crumb[]; cta?: boolean; second?: Action; fine?: ReactNode; /** Something from the next block overlaps the violet. */ stage?: boolean; children?: ReactNode;
}) {
  return (
    <section className="gd-top" data-visual={visual ? true : undefined} data-stage={stage || undefined}>
      {trail && <BreadcrumbJsonLd crumbs={trail} />}
      <div className="gd-wrap">
        <div>
          {trail && trail.length > 1 && (
            <nav aria-label="Breadcrumb" className="gd-trail">
              {trail.slice(0, -1).map((c) => <span key={c.path}><Link href={c.path}>{c.name}</Link> /</span>)}
              <span aria-current="page">{trail[trail.length - 1].name}</span>
            </nav>
          )}
          <h1>{title}</h1>
          {lede && <p className="gd-top-lede">{lede}</p>}
          {(cta || second) && (
            <div className="gd-acts">
              {cta && <TrialButton kind="white" />}
              {second && <Link href={second.href} className="gd-btn" data-kind="ghost">{second.label}</Link>}
            </div>
          )}
          {(fine ?? (cta && TRIAL_LINE)) && <p className="gd-top-fine">{fine ?? TRIAL_LINE}</p>}
          {children}
        </div>
        {visual && <div>{visual}</div>}
      </div>
    </section>
  );
}

export function Band({ tone, id, tight, title, lede, children }: { tone?: 'soft' | 'dark'; id?: string; tight?: boolean; title?: ReactNode; lede?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className={`${tight ? 'gd-sec-tight' : 'gd-sec'}${tone ? ` gd-${tone}` : ''} scroll-mt-20`}>
      <div className="gd-wrap">
        {title && <div className="gd-head"><h2>{title}</h2>{lede && <p className="gd-body">{lede}</p>}</div>}
        {children}
      </div>
    </section>
  );
}

export function Feature({ title, body, plan, visual, flip, id, link }: { title: ReactNode; body: ReactNode; plan?: string; visual: ReactNode; flip?: boolean; id?: string; link?: Action }) {
  return (
    <div className="gd-feat scroll-mt-28" data-flip={flip || undefined} id={id}>
      <div>
        <h2>{title}</h2>
        <p className="gd-body">{body}</p>
        {plan && <p className="gd-in">{plan}</p>}
        {link && <p className="gd-body"><Link href={link.href} className="gd-link">{link.label}<ArrowRight size={16} aria-hidden="true" /></Link></p>}
      </div>
      {visual}
    </div>
  );
}

export function LinkList({ items }: { items: { title: string; body: string; href: string }[] }) {
  return (
    <ul className="gd-links">
      {items.map((x) => <li key={x.href}><Link href={x.href}><b>{x.title}</b><span>{x.body}</span><ArrowRight size={18} aria-hidden="true" /></Link></li>)}
    </ul>
  );
}

export function Points({ items, two }: { items: { title: string; body: ReactNode }[]; two?: boolean }) {
  return <ul className="gd-points" data-two={two || undefined}>{items.map((x) => <li key={x.title}><h3>{x.title}</h3><p>{x.body}</p></li>)}</ul>;
}

export function Ticks({ items }: { items: readonly string[] }) {
  return <ul className="gd-ticks">{items.map((x) => <li key={x}><Check size={18} strokeWidth={2.75} aria-hidden="true" />{x}</li>)}</ul>;
}

/** Answers are plain <details>, so they are in the page for search engines and work without JavaScript. */
export function Questions({ title = 'Questions people ask first', items }: { title?: string; items: readonly { q: string; a: string }[] }) {
  return (
    <section className="gd-sec gd-soft">
      <div className="gd-wrap gd-two gd-faq">
        <h2>{title}</h2>
        <div>{items.map((f) => <details key={f.q}><summary>{f.q}<ChevronDown size={18} aria-hidden="true" /></summary><p>{f.a}</p></details>)}</div>
      </div>
    </section>
  );
}

export function EndBand({ title = 'Someone on your list would pick up today.', cta = true, second }: { title?: ReactNode; cta?: boolean; second?: Action }) {
  return (
    <section className="gd-end">
      <div className="gd-wrap">
        <h2>{title}</h2>
        <div className="gd-acts">
          {cta && <TrialButton kind="white" />}
          {second && <Link href={second.href} className="gd-btn" data-kind={cta ? 'ghost' : 'white'}>{second.label}</Link>}
        </div>
        {cta && <ul>{[`${TRIAL_DAYS} days free`, `${TRIAL_MINUTES} minutes of calls to the US and Canada`, 'No credit card'].map((x) => <li key={x}><Check size={16} strokeWidth={3} aria-hidden="true" />{x}</li>)}</ul>}
      </div>
    </section>
  );
}
