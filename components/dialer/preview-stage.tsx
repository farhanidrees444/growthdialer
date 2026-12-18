'use client';

import { useState, useCallback } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Phone, SkipForward, Star, Ban, FileText, Globe, X, Clock3, Repeat2, AlertTriangle } from 'lucide-react';
import { getAvatarGradient, getInitials } from '@/lib/dialer/avatar-color';
import { getLocalTime } from '@/lib/utils/timezone';
import type { LeadRecord } from '@/lib/dialer/dialer-types';
import { cn } from '@/lib/utils';

interface PreviewStageProps {
  lead: LeadRecord;
  onCall: () => void;
  onSkip: () => void;
  onMarkHot: () => void;
  onDnc: () => void;
  onClose?: () => void;
  disabled?: boolean;
}

function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 11 && digits[0] === '1') {
    return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return phone;
}

function timeAgo(iso: string | undefined): string {
  if (!iso) return 'Never called';
  const diff = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return 'Called today';
  if (days === 1) return '1 day ago';
  return `${days}d ago`;
}

export function PreviewStage({ lead, onCall, onSkip, onMarkHot, onDnc, onClose, disabled }: PreviewStageProps) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState('');
  const gradient = getAvatarGradient(lead.id);
  const tz = getLocalTime(lead.phone);
  const isHot = (lead.ai_score ?? 0) >= 70;
  const reduce = useReducedMotion();

  const handleNoteToggle = useCallback(() => setNoteOpen((p) => !p), []);
  const subtitle = [lead.title, lead.company].filter(Boolean).join(' · ');

  return (
    <motion.div
      key={lead.id}
      initial={reduce ? false : { opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      exit={reduce ? undefined : { opacity: 0, x: -8 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="flex min-h-full flex-col items-center px-4 pb-20 pt-6 sm:px-8 lg:pb-24 lg:pt-10"
    >
      <div className="w-full max-w-[600px] space-y-3">
        {/* Lead card */}
        <section aria-label="Lead" className="relative overflow-hidden rounded-gd-xl border border-gd-line bg-gd-panel shadow-gd-2">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-gd-md text-gd-fg-subtle outline-none transition-colors hover:bg-gd-hover hover:text-gd-fg focus-visible:shadow-[var(--gd-ring)]"
              aria-label="Close lead preview"
            >
              <X size={16} />
            </button>
          )}

          <div className="flex items-start gap-4 px-5 pb-5 pt-5">
            <div
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-lg font-semibold text-gd-fg"
              style={{ background: gradient.css }}
              aria-hidden
            >
              {getInitials(lead.name)}
            </div>
            <div className="min-w-0 flex-1 pr-8">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate font-display text-[26px] font-semibold leading-tight tracking-[-0.02em] text-gd-fg">{lead.name}</h1>
                {isHot && (
                  <span className="inline-flex h-5 items-center gap-1 rounded-full border border-gd-accent-line bg-gd-accent-soft px-2 text-[11px] font-semibold text-gd-accent-text">
                    <Star className="h-3 w-3 fill-current" aria-hidden />
                    Hot lead
                  </span>
                )}
              </div>
              {subtitle && <p className="mt-0.5 truncate text-[14px] text-gd-fg-muted">{subtitle}</p>}
            </div>
          </div>

          <dl className="grid grid-cols-2 border-t border-gd-line sm:grid-cols-4">
            <div className="col-span-2 border-b border-gd-line px-5 py-3 sm:border-b-0 sm:border-r">
              <dt className="flex items-center gap-1.5 text-[11.5px] font-medium text-gd-fg-subtle">
                <Phone className="h-3 w-3" aria-hidden /> Phone
              </dt>
              <dd className="mt-1 font-mono text-[14px] tabular-nums text-gd-fg">{formatPhone(lead.phone)}</dd>
            </div>
            <div className="border-r border-gd-line px-5 py-3">
              <dt className="flex items-center gap-1.5 text-[11.5px] font-medium text-gd-fg-subtle">
                <Clock3 className="h-3 w-3" aria-hidden /> Last called
              </dt>
              <dd className="mt-1 text-[13px] text-gd-fg">{timeAgo(lead.last_called_at ?? undefined)}</dd>
            </div>
            <div className="px-5 py-3">
              <dt className="flex items-center gap-1.5 text-[11.5px] font-medium text-gd-fg-subtle">
                <Repeat2 className="h-3 w-3" aria-hidden /> Attempts
              </dt>
              <dd className="mt-1 text-[13px] tabular-nums text-gd-fg">{lead.call_attempts ?? 0}</dd>
            </div>
          </dl>

          {(tz.hasData || (lead.tags && lead.tags.length > 0)) && (
            <div className="flex flex-wrap items-center gap-2 border-t border-gd-line px-5 py-3">
              {tz.hasData && (
                <span
                  className={cn(
                    'inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium',
                    tz.isUnsafe
                      ? 'border-gd-danger/30 bg-gd-danger-soft text-gd-danger'
                      : tz.isCaution
                        ? 'border-gd-warn/30 bg-gd-warn-soft text-gd-warn'
                        : 'border-gd-line bg-gd-raised text-gd-fg-muted',
                  )}
                >
                  {tz.isUnsafe ? <AlertTriangle className="h-3 w-3" aria-hidden /> : <Globe className="h-3 w-3" aria-hidden />}
                  {tz.stateAbbr} · {tz.time}
                  {tz.isUnsafe ? ' · Outside calling hours' : !tz.isCaution ? ' · Good time to call' : ''}
                </span>
              )}
              {lead.tags?.map((t) => (
                <span key={t} className="inline-flex h-6 items-center rounded-full border border-gd-line bg-gd-raised px-2.5 text-[12px] text-gd-fg-muted">
                  {t}
                </span>
              ))}
            </div>
          )}
        </section>

        {/* Primary action */}
        <button
          type="button"
          onClick={onCall}
          disabled={disabled}
          aria-label={`Call ${lead.name}`}
          aria-keyshortcuts="Space"
          className="flex h-12 w-full items-center justify-center gap-2.5 rounded-gd-lg bg-gd-accent text-[15px] font-semibold text-gd-accent-fg shadow-gd-1 outline-none transition-[background-color,transform] duration-150 hover:bg-gd-accent-hover active:scale-[0.99] focus-visible:shadow-[var(--gd-ring)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Phone className="h-[18px] w-[18px]" aria-hidden />
          Call {lead.name.split(' ')[0]}
          <kbd className="ml-1 hidden rounded-[4px] border border-gd-line-strong px-1.5 font-sans text-[11px] font-medium text-gd-fg [@media(pointer:fine)]:inline">
            Space
          </kbd>
        </button>
        {disabled && (
          <p className="text-center text-[12px] text-gd-fg-subtle">Calling unlocks once your phone line is connected and a caller ID is selected.</p>
        )}

        {/* Secondary actions */}
        <div className="grid grid-cols-3 gap-2">
          <SecondaryButton icon={<SkipForward className="h-4 w-4" />} label="Skip" hotkey="S" onClick={onSkip} />
          <SecondaryButton
            icon={<Star className={cn('h-4 w-4', isHot && 'fill-current')} />}
            label={isHot ? 'Hot' : 'Mark hot'}
            hotkey="H"
            onClick={onMarkHot}
            active={isHot}
          />
          <SecondaryButton icon={<Ban className="h-4 w-4" />} label="Do not call" hotkey="" onClick={onDnc} danger />
        </div>

        {/* Quick note */}
        <div className="pt-1">
          <button
            type="button"
            onClick={handleNoteToggle}
            aria-expanded={noteOpen}
            className="flex items-center gap-2 rounded-gd-sm text-[13px] text-gd-fg-subtle outline-none transition-colors hover:text-gd-fg focus-visible:shadow-[var(--gd-ring)]"
          >
            <FileText className="h-4 w-4" aria-hidden />
            {noteOpen ? 'Hide note' : 'Add a pre-call note'}
          </button>
          <motion.div
            initial={false}
            animate={{ height: noteOpen ? 'auto' : 0, opacity: noteOpen ? 1 : 0 }}
            transition={reduce ? { duration: 0 } : undefined}
            className="overflow-hidden"
          >
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Talking points, objections to expect…"
              aria-label="Pre-call note"
              rows={3}
              className="dash-input mt-2 w-full resize-none px-3 py-2"
            />
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
}

function SecondaryButton({
  icon, label, hotkey, onClick, active, danger,
}: {
  icon: React.ReactNode;
  label: string;
  hotkey: string;
  onClick: () => void;
  active?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-keyshortcuts={hotkey || undefined}
      className={cn(
        'flex h-10 items-center justify-center gap-2 rounded-gd-md border text-[13px] font-medium outline-none transition-colors duration-150 focus-visible:shadow-[var(--gd-ring)]',
        active
          ? 'border-gd-accent-line bg-gd-accent-soft text-gd-accent-text'
          : danger
            ? 'border-gd-line bg-gd-panel text-gd-fg-muted shadow-gd-1 hover:border-gd-danger/35 hover:bg-gd-danger-soft hover:text-gd-danger'
            : 'border-gd-line bg-gd-panel text-gd-fg-muted shadow-gd-1 hover:border-gd-line-strong hover:bg-gd-raised hover:text-gd-fg',
      )}
    >
      {icon}
      {label}
      {hotkey && (
        <kbd className="hidden rounded-[4px] border border-gd-line-strong px-1 font-sans text-[10px] leading-4 text-gd-fg-subtle [@media(pointer:fine)]:inline">
          {hotkey}
        </kbd>
      )}
    </button>
  );
}
