'use client';

/**
 * Client primitives: modal (native <dialog>), popover, toasts and a small
 * hook for running server actions with feedback. No UI library on purpose.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

// ─── Toasts ────────────────────────────────────────────────────────────

type ToastItem = { id: number; text: string; tone: 'ok' | 'bad' };
let toasts: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function toast(text: string, tone: 'ok' | 'bad' = 'ok') {
  const id = nextId++;
  toasts = [...toasts, { id, text, tone }];
  emit();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== id);
    emit();
  }, 3800);
}
toast.error = (text: string) => toast(text, 'bad');

const EMPTY: ToastItem[] = [];

export function Toaster() {
  const items = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => toasts,
    () => EMPTY,
  );
  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[100] flex flex-col items-end gap-2">
      {items.map((t) => (
        <div
          key={t.id}
          className={cn(
            'pointer-events-auto flex items-center gap-2 rounded-md border bg-overlay px-3 py-2 text-[13px] text-fg shadow-pop',
            t.tone === 'bad' ? 'border-bad/40' : 'border-line-strong',
          )}
        >
          <span aria-hidden className={cn('h-1.5 w-1.5 rounded-full', t.tone === 'bad' ? 'bg-bad' : 'bg-ok')} />
          {t.text}
        </div>
      ))}
    </div>
  );
}

// ─── Server action runner ──────────────────────────────────────────────

export type ActionResult = { ok: true; id?: string } | { ok: false; error: string };

export function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = useCallback(
    (fn: () => Promise<ActionResult>, success?: string, after?: (res: ActionResult & { ok: true }) => void) =>
      start(async () => {
        try {
          const res = await fn();
          if (!res.ok) {
            toast.error(res.error);
            return;
          }
          if (success) toast(success);
          after?.(res);
          router.refresh();
        } catch {
          toast.error('Something went wrong. Try again.');
        }
      }),
    [router],
  );
  return { pending, run };
}

// ─── Modal ─────────────────────────────────────────────────────────────

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-label={title}
      className={cn(
        'm-auto w-[min(92vw,30rem)] rounded-xl border border-line-strong bg-overlay p-0 text-fg shadow-pop backdrop:bg-black/60 backdrop:backdrop-blur-[2px]',
        className,
      )}
    >
      {open && (
        <div className="p-5">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-[17px] font-semibold tracking-[-0.01em]">{title}</h2>
              {description && <p className="mt-0.5 text-[12.5px] text-subtle">{description}</p>}
            </div>
            <button type="button" onClick={onClose} className="rounded-md p-1 text-subtle hover:bg-hover hover:text-fg" aria-label="Close">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

// ─── Popover ───────────────────────────────────────────────────────────

export function Popover({
  trigger,
  children,
  align = 'end',
  open: controlled,
  onOpenChange,
  triggerClassName,
  label,
}: {
  trigger: ReactNode;
  children: ReactNode;
  align?: 'start' | 'end';
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  triggerClassName?: string;
  label: string;
}) {
  const [inner, setInner] = useState(false);
  const open = controlled ?? inner;
  const setOpen = useCallback(
    (v: boolean) => {
      setInner(v);
      onOpenChange?.(v);
    },
    [onOpenChange],
  );
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, setOpen]);
  return (
    <div ref={wrap} className="relative inline-flex">
      <button type="button" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)} className={triggerClassName}>
        {trigger}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={label}
          className={cn(
            'absolute top-full z-50 mt-1.5 rounded-lg border border-line-strong bg-overlay p-2 shadow-pop',
            align === 'end' ? 'right-0' : 'left-0',
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}

/** datetime-local value for a timestamp, in the browser's local time. */
export function toLocalInput(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** datetime-local (local time) → ISO, so the server stores the right instant. */
export function localToIso(v: string): string {
  const t = new Date(v).getTime();
  return Number.isFinite(t) ? new Date(t).toISOString() : '';
}
