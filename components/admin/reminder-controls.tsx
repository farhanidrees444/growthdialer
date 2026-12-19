'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Check, Clock, Loader2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { SNOOZE_OPTIONS } from '@/lib/admin/snooze';
import {
  completeReminder,
  createReminder,
  deleteReminder,
  reopenReminder,
  snoozeReminder,
  updateReminder,
} from '@/app/(admin)/admin/actions';
import { cn } from '@/lib/utils';

export const pillBtn =
  'inline-flex h-7 items-center gap-1.5 rounded-gd-md border border-gd-line bg-gd-panel px-2.5 text-xs font-medium text-gd-fg-muted outline-none transition-colors hover:bg-gd-hover hover:text-gd-fg focus-visible:shadow-[var(--gd-ring)] disabled:opacity-50';

type Result = { ok: true } | { ok: false; error: string };

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<Result>, success?: string, after?: () => void) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      if (success) toast.success(success);
      after?.();
      router.refresh();
    });
  return { pending, run };
}

/** datetime-local value for a timestamp, in the browser's local time. */
function toLocalInput(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** datetime-local (local time) → ISO, so the server stores the right instant. */
function localToIso(v: string): string {
  const t = new Date(v).getTime();
  return Number.isFinite(t) ? new Date(t).toISOString() : '';
}

export function CompleteReminderButton({ id, compact = false }: { id: string; compact?: boolean }) {
  const { pending, run } = useAction();
  return (
    <button type="button" className={pillBtn} disabled={pending} onClick={() => run(() => completeReminder(id), 'Done')}>
      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Check className="h-3.5 w-3.5" aria-hidden />}
      {!compact && 'Complete'}
      {compact && <span className="sr-only">Complete</span>}
    </button>
  );
}

export function ReopenReminderButton({ id }: { id: string }) {
  const { pending, run } = useAction();
  return (
    <button type="button" className={pillBtn} disabled={pending} onClick={() => run(() => reopenReminder(id))}>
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
      className={cn(pillBtn, 'hover:text-gd-danger')}
      disabled={pending}
      onClick={() => {
        if (window.confirm('Delete this reminder? This cannot be undone.')) run(() => deleteReminder(id), 'Deleted');
      }}
      aria-label="Delete reminder"
    >
      <Trash2 className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}

/** Snooze menu: 1h … 1y presets plus a custom date and time. */
export function SnoozeMenu({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const { pending, run } = useAction();
  const pick = (option: string, at?: string) =>
    run(() => snoozeReminder(id, option, at), 'Snoozed', () => setOpen(false));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={pillBtn} disabled={pending}>
        {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Clock className="h-3.5 w-3.5" aria-hidden />}
        Snooze
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 border border-gd-line bg-gd-overlay p-2 text-gd-fg shadow-gd-3">
        <p className="px-1 pb-1 text-[11.5px] font-medium uppercase tracking-wide text-gd-fg-subtle">Snooze for</p>
        <div className="grid grid-cols-4 gap-1">
          {SNOOZE_OPTIONS.map((o) => (
            <button
              key={o.key}
              type="button"
              title={o.label}
              disabled={pending}
              onClick={() => pick(o.key)}
              className="h-7 rounded-gd-sm border border-gd-line text-xs font-medium tabular-nums text-gd-fg-muted outline-none transition-colors hover:bg-gd-hover hover:text-gd-fg focus-visible:shadow-[var(--gd-ring)]"
            >
              {o.key}
            </button>
          ))}
        </div>
        <form
          className="mt-2 flex items-center gap-1.5 border-t border-gd-line pt-2"
          onSubmit={(e) => {
            e.preventDefault();
            const iso = localToIso(custom);
            if (!iso) return toast.error('Pick a date and time.');
            pick('custom', iso);
          }}
        >
          <Input
            type="datetime-local"
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            aria-label="Custom snooze date and time"
            className="h-7 text-xs"
          />
          <button type="submit" className={pillBtn} disabled={pending || !custom}>
            Set
          </button>
        </form>
      </PopoverContent>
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

/** Add or edit a reminder. Without `draft.id` it creates one. */
export function ReminderDialog({
  open,
  onOpenChange,
  draft,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  draft?: ReminderDraft;
}) {
  const { pending, run } = useAction();
  const editing = Boolean(draft?.id);
  const initialDue = draft?.dueAt ? Date.parse(draft.dueAt) : NaN;
  // Default for new reminders: one hour from when the dialog was first rendered.
  const [fallbackDue] = useState(() => Date.now() + 3_600_000);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{editing ? 'Edit reminder' : 'Add reminder'}</DialogTitle>
          <DialogDescription>Shows in the reminders bar when it is due.</DialogDescription>
        </DialogHeader>
        {open && (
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
              run(
                () => (draft?.id ? updateReminder(draft.id, input) : createReminder(input)),
                editing ? 'Saved' : 'Reminder added',
                () => onOpenChange(false),
              );
            }}
          >
            <label className="block space-y-1">
              <span className="text-[12.5px] font-medium text-gd-fg-muted">Title</span>
              <Input name="title" required maxLength={300} defaultValue={draft?.title ?? ''} autoFocus />
            </label>
            <label className="block space-y-1">
              <span className="text-[12.5px] font-medium text-gd-fg-muted">Due</span>
              <Input
                name="due"
                type="datetime-local"
                required
                defaultValue={toLocalInput(Number.isFinite(initialDue) ? initialDue : fallbackDue)}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[12.5px] font-medium text-gd-fg-muted">Link (optional)</span>
              <Input name="link" placeholder="https://… or /admin/customers/…" defaultValue={draft?.link ?? ''} />
            </label>
            <label className="block space-y-1">
              <span className="text-[12.5px] font-medium text-gd-fg-muted">Notes (optional)</span>
              <Textarea name="notes" rows={3} maxLength={5000} defaultValue={draft?.notes ?? ''} />
            </label>
            <DialogFooter>
              <Button type="submit" disabled={pending} className="bg-gd-accent text-gd-accent-fg hover:bg-gd-accent-hover">
                {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                {editing ? 'Save' : 'Add reminder'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function AddReminderButton({ className, label = 'Add reminder' }: { className?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  // Remount the dialog on every open so its default due time is fresh.
  const [session, setSession] = useState(0);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSession((n) => n + 1);
          setOpen(true);
        }}
        className={cn(
          'inline-flex h-8 items-center gap-1.5 rounded-gd-md bg-gd-accent px-3 text-[13px] font-medium text-gd-accent-fg outline-none transition-colors hover:bg-gd-accent-hover focus-visible:shadow-[var(--gd-ring)]',
          className,
        )}
      >
        <Plus className="h-4 w-4" aria-hidden />
        <span className="hidden sm:inline">{label}</span>
        <span className="sr-only sm:hidden">{label}</span>
      </button>
      <ReminderDialog key={session} open={open} onOpenChange={setOpen} />
    </>
  );
}

export function EditReminderButton({ draft }: { draft: ReminderDraft }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={pillBtn} onClick={() => setOpen(true)}>
        Edit
      </button>
      <ReminderDialog open={open} onOpenChange={setOpen} draft={draft} />
    </>
  );
}
