import type { ReactNode } from 'react';

/** One group of settings: what it is on the left, the choices on the right. */
export function SetPart({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="set">
      <div className="set-about"><h2 className="h15">{title}</h2><p>{text}</p></div>
      <div className="set-rows">{children}</div>
    </section>
  );
}

/** One setting. `id` ties the words to the control for screen readers. */
export function SetRow({ id, title, text, children }: { id: string; title: string; text?: ReactNode; children?: ReactNode }) {
  return (
    <div className="set-row">
      <div className="set-text"><div id={`${id}-label`} className="t">{title}</div>{text && <div id={`${id}-help`} className="mute">{text}</div>}</div>
      {children}
    </div>
  );
}

export function Switch({ id, on, disabled, onToggle }: { id: string; on: boolean; disabled?: boolean; onToggle: () => void }) {
  return <button type="button" role="switch" className="switch" aria-checked={on} aria-labelledby={`${id}-label`} aria-describedby={`${id}-help`} disabled={disabled} onClick={onToggle}><span aria-hidden="true" /></button>;
}
