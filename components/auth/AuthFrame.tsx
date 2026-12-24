import type { ReactNode } from 'react';
import { Check, Phone } from 'lucide-react';
import { BrandLogo } from '@/components/ui/brand-logo';

/** Every page before the app: the form on white, and beside it the violet of the website. */
export function AuthFrame({ aside, children }: { aside: ReactNode; children: ReactNode }) {
  return (
    <div className="auth">
      <main className="auth-main">
        <BrandLogo href="https://growthdialer.com" showText size="nav" wordmarkTone="onLight" priority />
        <div className="auth-box">{children}</div>
      </main>
      {aside}
    </div>
  );
}

const Y = [30, 95, 160, 225, 290];
const LIVE = 1;

/** Five lines out, one person on. The same picture as the dialer on the home page. */
export function AuthAside({ title, points }: { title: string; points?: readonly string[] }) {
  return (
    <aside className="auth-aside">
      <div className="auth-lines" aria-hidden="true">
        <svg viewBox="0 0 400 320" preserveAspectRatio="none">
          {Y.map((y, i) => <path key={y} data-live={i === LIVE || undefined} d={`M400 ${y} C 230 ${y}, 200 160, 0 160`} />)}
        </svg>
        <span className="auth-you">You</span>
        {Y.map((y, i) => <span key={y} className="auth-dot" data-live={i === LIVE || undefined} style={{ top: `${(y / 320) * 100}%` }}><Phone size={17} /></span>)}
      </div>
      <h2>{title}</h2>
      {points && <ul>{points.map((p) => <li key={p}><Check size={18} strokeWidth={3} aria-hidden="true" />{p}</li>)}</ul>}
    </aside>
  );
}
