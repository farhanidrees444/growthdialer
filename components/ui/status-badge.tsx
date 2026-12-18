import { cn } from '@/lib/utils';

export type StatusTone = 'neutral' | 'accent' | 'success' | 'warn' | 'danger' | 'info';

const TONE: Record<StatusTone, { chip: string; dot: string }> = {
  neutral: { chip: 'border-gd-line bg-gd-raised text-gd-fg-muted', dot: 'bg-gd-fg-subtle' },
  accent: { chip: 'border-gd-accent-line bg-gd-accent-soft text-gd-accent-text', dot: 'bg-gd-accent' },
  success: { chip: 'border-gd-success/25 bg-gd-success-soft text-gd-success', dot: 'bg-gd-success' },
  warn: { chip: 'border-gd-warn/25 bg-gd-warn-soft text-gd-warn', dot: 'bg-gd-warn' },
  danger: { chip: 'border-gd-danger/25 bg-gd-danger-soft text-gd-danger', dot: 'bg-gd-danger' },
  info: { chip: 'border-gd-info/25 bg-gd-info-soft text-gd-info', dot: 'bg-gd-info' },
};

/** Call dispositions + lead statuses → tone. Unknown keys fall back to neutral. */
const KEY_TONE: Record<string, StatusTone> = {
  interested: 'success',
  meeting_booked: 'accent',
  meeting: 'accent',
  qualified: 'success',
  won: 'success',
  connected: 'success',
  completed: 'success',
  answered: 'success',
  active: 'success',
  callback: 'warn',
  follow_up: 'warn',
  pending: 'warn',
  in_progress: 'info',
  ringing: 'info',
  new: 'info',
  contacted: 'info',
  voicemail: 'neutral',
  no_answer: 'neutral',
  busy: 'neutral',
  paused: 'neutral',
  draft: 'neutral',
  not_interested: 'danger',
  wrong_number: 'danger',
  failed: 'danger',
  dnc: 'danger',
  lost: 'danger',
  missed: 'danger',
};

export function toneForStatus(key: string | null | undefined): StatusTone {
  if (!key) return 'neutral';
  return KEY_TONE[key.toLowerCase().replace(/[\s-]+/g, '_')] ?? 'neutral';
}

export function StatusBadge({
  tone,
  status,
  children,
  dot = true,
  className,
}: {
  /** Explicit tone; otherwise derived from `status`. */
  tone?: StatusTone;
  status?: string | null;
  children: React.ReactNode;
  dot?: boolean;
  className?: string;
}) {
  const t = TONE[tone ?? toneForStatus(status)];
  return (
    <span
      className={cn(
        'inline-flex h-5 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2 text-[11px] font-medium',
        t.chip,
        className,
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', t.dot)} aria-hidden />}
      {children}
    </span>
  );
}
