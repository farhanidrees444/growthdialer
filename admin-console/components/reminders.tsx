'use client';

import { useState } from 'react';
import { Check, Clock, Loader2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { SNOOZE_OPTIONS } from '@/lib/logic/snooze';
import {
  completeReminder,
  createReminder,
  deleteReminder,
  reopenReminder,
  snoozeReminder,
  updateReminder,
} from '@/lib/data/actions';
import { cn } from '@/lib/cn';
import { btn, inputCls, labelCls } from '@/components/ui';
import { Modal, Popover, localToIso, toLocalInput, toast, useAction } from '@/components/kit';

const chip = cn(btn.base, btn.secondary, btn.sm);

export function CompleteReminderButton({ id, compact = false }: { id: string; compact?: boolean }) {
  const { pending, run } = useAction();
  return (
    <button type="button" className={chip} disabled={pending} onClick={() => run(() => completeReminder(id), 'Done')}>
      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Check className="h-3.5 w-3.5" aria-hidden />}
      {compact ? <span className="sr-only">Complete</span> : 'Complete'}
    </button>
  );
}

export function ReopenReminderButton({ id }: { id: string }) {
  const { pending, run } = useAction();
  return (
    <button type="button" className={chip} disabled={pending} onClick={() => run(() => reopenReminder(id))}>
      <RotateCcw className="h-3.5 w-3.5" aria-hidden />
      Reopen
    </button>
  );
}

export function DeleteReminderButton({ id }: { id: string }) {
  const { pending, run } = useAction();
  return (
    <button
      type="button"
      className={cn(chip, 'hover:text-bad')}
      disabled={pending}
      aria-label="Delete reminder"
      onClick={() => {
        if (window.confirm('Delete this reminder? This cannot be undone.')) run(() => deleteReminder(id), 'Deleted');
      }}
    >
      <Trash2 className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}

/** Snooze: 1h … 1y presets plus a custom date and time. */
export function SnoozeMenu({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const { pending, run } = useAction();
  const pick = (option: string, at?: string) => run(() => snoozeReminder(id, option, at), 'Snoozed', () => setOpen(false));
  return (
    <Popover
      label="Snooze reminder"
      open={open}
      onOpenChange={setOpen}
      triggerClassName={chip}
      trigger={
        <>
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Clock className="h-3.5 w-3.5" aria-hidden />}
          Snooze
        </>
      }
    >
      <div className="w-72">
        <p className="px-1 pb-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-subtle">Snooze for</p>
        <div className="grid grid-cols-4 gap-1">
          {SNOOZE_OPTIONS.map((o) => (
            <button
              key={o.key}
              type="button"
              title={o.label}
              disabled={pending}
              onClick={() => pick(o.key)}
              className="h-7 rounded-sm border border-line font-mono text-[11.5px] text-muted transition-colors hover:border-accent-line hover:bg-accent-soft hover:text-fg"
            >
              {o.key}
            </button>
          ))}
        </div>
        <form
          className="mt-2 flex items-center gap-1.5 border-t border-line pt-2"
          onSubmit={(e) => {
            e.preventDefault();
            const iso = localToIso(custom);
            if (!iso) return toast.error('Pick a date and time.');
            pick('custom', iso);
          }}
        >
          <input
            type="datetime-local"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            aria-label="Custom snooze date and time"
            className={cn(inputCls, 'h-7 px-2 text-[12px]')}
          />
          <button type="submit" className={chip} disabled={pending || !custom}>
            Set
          </button>
        </form>
      </div>
    </Popover>
  );
}

export interface ReminderDraft {
  id?: string;
  title?: string;
  dueAt?: string;
  link?: string | null;
  notes?: string | null;
}

function ReminderForm({ draft, onDone }: { draft?: ReminderDraft; onDone: () => void }) {
  const { pending, run } = useAction();
  const editing = Boolean(draft?.id);
  const initialDue = draft?.dueAt ? Date.parse(draft.dueAt) : NaN;
  const [fallbackDue] = useState(() => Date.now() + 3_600_000);
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const input = {
          title: String(fd.get('title') ?? ''),
          dueAt: localToIso(String(fd.get('due') ?? '')),
          link: String(fd.get('link') ?? ''),
          notes: String(fd.get('notes') ?? ''),
        };
        run(() => (draft?.id ? updateReminder(draft.id, input) : createReminder(input)), editing ? 'Saved' : 'Reminder added', onDone);
      }}
    >
      <label className="block space-y-1">
        <span className={labelCls}>Title</span>
        <input name="title" required maxLength={300} defaultValue={draft?.title ?? ''} autoFocus className={inputCls} />
      </label>
      <label className="block space-y-1">
        <span className={labelCls}>Due</span>
        <input
          name="due"
          type="datetime-local"
          required
          defaultValue={toLocalInput(Number.isFinite(initialDue) ? initialDue : fallbackDue)}
          className={inputCls}
        />
      </label>
      <label className="block space-y-1">
        <span className={labelCls}>Link (optional)</span>
        <input name="link" placeholder="https://… or /customers/…" defaultValue={draft?.link ?? ''} className={inputCls} />
      </label>
      <label className="block space-y-1">
        <span className={labelCls}>Notes (optional)</span>
        <textarea name="notes" rows={3} maxLength={5000} defaultValue={draft?.notes ?? ''} className={cn(inputCls, 'h-auto py-2')} />
      </label>
      <div className="flex justify-end pt-1">
        <button type="submit" disabled={pending} className={cn(btn.base, btn.primary)}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {editing ? 'Save' : 'Add reminder'}
        </button>
      </div>
    </form>
  );
}

export function AddReminderButton({ className, label = 'Add reminder', compact }: { className?: string; label?: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSession((n) => n + 1);
          setOpen(true);
        }}
        className={cn(btn.base, btn.primary, compact && btn.sm, className)}
      >
        <Plus className="h-4 w-4" aria-hidden />
        {label}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Add reminder" description="Shows in the reminders bar when it is due.">
        <ReminderForm key={session} onDone={() => setOpen(false)} />
      </Modal>
    </>
  );
}

export function EditReminderButton({ draft, label = 'Edit', className }: { draft: ReminderDraft; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className ?? chip} onClick={() => setOpen(true)}>
        {label}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Edit reminder">
        <ReminderForm draft={draft} onDone={() => setOpen(false)} />
      </Modal>
    </>
  );
}
