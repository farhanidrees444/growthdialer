'use client';

import { useEffect, useRef, useState } from 'react';
import { ImageUp, Minus, Plus } from 'lucide-react';

const VIEW = 240, OUT = 320;

/** Loads any picture the browser can read, turned the right way up. */
async function open(file: File): Promise<ImageBitmap> {
  return createImageBitmap(file, { imageOrientation: 'from-image' });
}

/** Pick a picture, move it into the circle, save. The original never leaves the computer: only the small square is sent. */
export function PictureEditor({ onSave, onClose }: { onSave: (picture: Blob) => Promise<string | null>; onClose: () => void }) {
  const [image, setImage] = useState<ImageBitmap | null>(null);
  const [zoom, setZoom] = useState(1);
  const [at, setAt] = useState({ x: 0, y: 0 });
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; from: { x: number; y: number } } | null>(null);

  // The picture always covers the circle, so it can only be moved as far as its own edges.
  const base = image ? VIEW / Math.min(image.width, image.height) : 1;
  const size = image ? { w: image.width * base * zoom, h: image.height * base * zoom } : { w: VIEW, h: VIEW };
  const hold = (p: { x: number; y: number }, s = size) => ({ x: Math.max(-(s.w - VIEW) / 2, Math.min((s.w - VIEW) / 2, p.x)), y: Math.max(-(s.h - VIEW) / 2, Math.min((s.h - VIEW) / 2, p.y)) });

  useEffect(() => {
    const el = canvas.current, ctx = el?.getContext('2d');
    if (!el || !ctx || !image) return;
    const k = el.width / VIEW;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, VIEW, VIEW);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, (VIEW - size.w) / 2 + at.x, (VIEW - size.h) / 2 + at.y, size.w, size.h);
  }, [image, at, size.w, size.h]);

  const take = async (file: File | undefined) => {
    setError('');
    if (!file) return;
    if (file.size > 25_000_000) { setError('This file is larger than 25 MB. Choose a smaller one.'); return; }
    try {
      const next = await open(file);
      setImage(next); setZoom(1); setAt({ x: 0, y: 0 });
    } catch {
      setError('We could not read this file. Choose a JPG, PNG or WebP picture.');
    }
  };
  const changeZoom = (z: number) => {
    const next = Math.max(1, Math.min(4, z));
    setZoom(next);
    if (image) setAt((p) => hold(p, { w: image.width * base * next, h: image.height * base * next }));
  };
  const save = async () => {
    const el = canvas.current;
    if (!el || busy) return;
    setBusy(true); setError('');
    const blob = await new Promise<Blob | null>((done) => el.toBlob(done, 'image/jpeg', 0.9));
    const problem = blob ? await onSave(blob) : 'We could not read this picture. Try another one.';
    setBusy(false);
    if (problem) setError(problem); else onClose();
  };

  return (
    <div className="pic-edit" onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files[0]); }}>
      {image ? (
        <>
          <canvas
            ref={canvas} width={OUT} height={OUT} tabIndex={0} role="img" aria-label="Your picture in the circle. Drag it, or use the arrow keys."
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, from: at }; }}
            onPointerMove={(e) => { const d = drag.current; if (d) setAt(hold({ x: d.from.x + e.clientX - d.x, y: d.from.y + e.clientY - d.y })); }}
            onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
            onWheel={(e) => changeZoom(zoom - e.deltaY / 600)}
            onKeyDown={(e) => { const s = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key]; if (s) { e.preventDefault(); setAt((p) => hold({ x: p.x + s[0], y: p.y + s[1] })); } }}
          />
          <div className="pic-zoom"><Minus size={15} aria-hidden="true" /><input type="range" min={1} max={4} step={0.02} value={zoom} aria-label="Zoom" onChange={(e) => changeZoom(Number(e.target.value))} /><Plus size={15} aria-hidden="true" /></div>
        </>
      ) : (
        <label className="pic-drop" data-over={over}>
          <ImageUp size={22} aria-hidden="true" /><b>Choose a picture</b><span className="mute">or drop one here</span>
          <input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" className="sr-only" onChange={(e) => void take(e.target.files?.[0])} />
        </label>
      )}
      {error && <p role="alert" className="m-0 text-[var(--bad)]">{error}</p>}
      <div className="flex gap-2">
        {image && <button type="button" className="btn btn-40 btn-primary flex-1" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save picture'}</button>}
        {image ? <label className="btn btn-40 cursor-pointer">Choose another<input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" className="sr-only" onChange={(e) => void take(e.target.files?.[0])} /></label> : <button type="button" className="btn btn-40 btn-wide" onClick={onClose}>Cancel</button>}
      </div>
    </div>
  );
}
