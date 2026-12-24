'use client';

import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

const read = (key: string) => { try { const n = Number(localStorage.getItem(key)); return n >= 24 && n <= 76 ? n : 0; } catch { return 0; } };

/**
 * The line between a list and what is open beside it. Drag it, or use the arrow keys, to give either side more room;
 * a double click puts it back. The width is kept on this device. It stands inside `.split`, between the two parts.
 */
export function SplitHandle({ name, label }: { name: string; label: string }) {
  const line = useRef<HTMLDivElement>(null);
  const key = `gd_v2_split_${name}`;
  const box = () => line.current?.parentElement ?? null;
  const set = (percent: number | null) => {
    const el = box();
    if (!el) return;
    if (percent === null) el.style.removeProperty('--split'); else el.style.setProperty('--split', `${percent}%`);
    try { if (percent === null) localStorage.removeItem(key); else localStorage.setItem(key, String(Math.round(percent * 10) / 10)); } catch { /* kept for this visit */ }
  };
  useEffect(() => { const saved = read(key); if (saved) line.current?.parentElement?.style.setProperty('--split', `${saved}%`); }, [key]);
  const now = () => { const el = box(), at = line.current?.getBoundingClientRect(); if (!el || !at) return 50; const r = el.getBoundingClientRect(); return ((at.left + at.width / 2 - r.left) / r.width) * 100; };
  // Neither side gets too narrow to read.
  const fit = (percent: number) => { const width = box()?.getBoundingClientRect().width ?? 1000; const least = Math.max(24, (340 / width) * 100); return Math.min(100 - least, Math.max(least, percent)); };
  return (
    <div
      ref={line} role="separator" aria-orientation="vertical" aria-label={label} tabIndex={0} className="split-line" title="Drag to resize. Double click to reset."
      onDoubleClick={() => set(null)}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); set(fit(now() + (e.key === 'ArrowLeft' ? -3 : 3))); } }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        const el = e.currentTarget, r = box()!.getBoundingClientRect();
        el.setPointerCapture(e.pointerId); el.dataset.drag = 'true';
        const move = (m: PointerEvent) => set(fit(((m.clientX - r.left) / r.width) * 100));
        const stop = () => { delete el.dataset.drag; el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', stop); el.removeEventListener('pointercancel', stop); };
        el.addEventListener('pointermove', move); el.addEventListener('pointerup', stop); el.addEventListener('pointercancel', stop);
      }}
    />
  );
}

/** Closes what is open beside a list, so the list has the whole page. */
export function SplitClose({ onClose, label }: { onClose: () => void; label: string }) {
  return <button type="button" className="btn btn-icon36 btn-ghost split-x" aria-label={label} title={`${label}  Esc`} onClick={onClose}><X size={17} aria-hidden="true" /></button>;
}
