'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, Clock3, FileText, X, Calendar } from 'lucide-react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import type { LeadRecord } from '@/lib/dialer/dialer-types';
import { useWorkspaceDispositions } from '@/hooks/use-workspace-dispositions';
import type { WorkspaceDispositionDef } from '@/lib/dispositions/defaults';
import { emitMilestoneFromDisposition } from '@/lib/ui/milestone-events';
import { playDispositionClick } from '@/lib/ui/sound-preferences';
import { cn } from '@/lib/utils';

interface DispositionModalProps {
  open: boolean;
  lead: LeadRecord | null;
  callDuration: number;
  onSave: (disposition: string, notes?: string, callbackAt?: string, meetingAt?: string) => void;
  onClose: () => void;
}

const CATEGORY_DOT: Record<string, string> = {
  positive: 'bg-gd-success',
  neutral: 'bg-gd-info',
  negative: 'bg-gd-danger',
};

function QuickPick({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        'flex h-8 items-center rounded-gd-md border px-2.5 text-[12px] font-medium outline-none transition-colors focus-visible:shadow-[var(--gd-ring)]',
        active
          ? 'border-gd-accent-line bg-gd-accent-soft text-gd-accent-text'
          : 'border-gd-line bg-gd-panel text-gd-fg-muted hover:border-gd-line-strong hover:text-gd-fg',
      )}
    >
      {label}
    </button>
  );
}

function fmt(seconds: number) {
  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

function getLastNoteLines(notes: string | undefined, maxLines = 3): string | null {
  if (!notes?.trim()) return null;
  const lines = notes.trim().split('\n').filter(Boolean);
  return lines.slice(-maxLines).join('\n');
}

export function DispositionModal({ open, lead, callDuration, onSave, onClose }: DispositionModalProps) {
  const { dispositions } = useWorkspaceDispositions();
  const [selected, setSelected] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [showCallback, setShowCallback] = useState(false);
  const [showMeeting, setShowMeeting] = useState(false);
  const [callbackAt, setCallbackAt] = useState('');
  const [meetingAt, setMeetingAt] = useState('');
  const [callbackPick, setCallbackPick] = useState<string | null>(null);
  const [meetingPick, setMeetingPick] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setSelected(null);
      setNotes('');
      setShowCallback(false);
      setShowMeeting(false);
      setCallbackAt('');
      setMeetingAt('');
      setCallbackPick(null);
      setMeetingPick(null);
    }
  }, [open]);

  const handleSelect = useCallback((disp: WorkspaceDispositionDef) => {
    setSelected(disp.key);
    setShowCallback(disp.triggers_callback);
    setShowMeeting(disp.triggers_meeting);
  }, []);

  const handleSubmit = useCallback(() => {
    if (!selected) return;
    emitMilestoneFromDisposition(selected);
    playDispositionClick();
    onSave(selected, notes || undefined, callbackAt || undefined, meetingAt || undefined);
  }, [selected, notes, callbackAt, meetingAt, onSave]);

  // Hotkey: 1-8 + Enter
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
      const digit = parseInt(e.key, 10);
      const byHotkey = dispositions.find((d) => d.hotkey === digit);
      if (byHotkey) {
        e.preventDefault();
        handleSelect(byHotkey);
      }
      if (e.key === 'Enter' && selected) {
        e.preventDefault();
        handleSubmit();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, selected, handleSelect, handleSubmit, dispositions]);

  const recentNote = getLastNoteLines(lead?.notes ?? undefined);
  const selectedDisposition = dispositions.find((d) => d.key === selected);

  const callbackOptions = [
    { label: 'In 1 hour', value: () => new Date(Date.now() + 3600000).toISOString() },
    { label: 'Tomorrow 10am', value: () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); return d.toISOString(); } },
    { label: 'Next Monday', value: () => { const d = new Date(); const day = d.getDay(); const diff = (8 - day) % 7 || 7; d.setDate(d.getDate() + diff); d.setHours(10, 0, 0, 0); return d.toISOString(); } },
  ];
  const meetingOptions = [
    { label: 'Tomorrow 10am', value: () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(10, 0, 0, 0); return d.toISOString(); } },
    { label: 'Tomorrow 2pm', value: () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(14, 0, 0, 0); return d.toISOString(); } },
    { label: 'Next Monday', value: () => { const d = new Date(); const day = d.getDay(); const diff = (8 - day) % 7 || 7; d.setDate(d.getDate() + diff); d.setHours(10, 0, 0, 0); return d.toISOString(); } },
  ];
  const maxHotkey = dispositions.reduce((m, d) => Math.max(m, d.hotkey ?? 0), 0);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100svh-1.5rem)] w-[calc(100vw-1rem)] max-w-[560px] gap-0 overflow-y-auto p-0 sm:w-[calc(100vw-2rem)]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-gd-line px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold tracking-tight text-gd-fg">Log call outcome</h2>
            {lead && (
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-gd-fg-muted">
                <span className="truncate font-medium text-gd-fg">{lead.name}</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Clock3 className="h-3.5 w-3.5 text-gd-fg-subtle" aria-hidden />
                  {fmt(callDuration)}
                </span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-gd-md text-gd-fg-subtle outline-none transition-colors hover:bg-gd-hover hover:text-gd-fg focus-visible:shadow-[var(--gd-ring)]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Outcomes */}
        <div role="radiogroup" aria-label="Call outcome" className="grid grid-cols-2 gap-1.5 p-4 sm:grid-cols-2">
          {dispositions.map((disp) => {
            const isSelected = selected === disp.key;
            return (
              <button
                key={disp.key}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-keyshortcuts={disp.hotkey ? String(disp.hotkey) : undefined}
                onClick={() => handleSelect(disp)}
                className={cn(
                  'group flex h-11 items-center gap-2.5 rounded-gd-md border px-3 text-left text-[13.5px] font-medium outline-none transition-colors duration-150 focus-visible:shadow-[var(--gd-ring)]',
                  isSelected
                    ? 'border-gd-accent bg-gd-accent-soft text-gd-fg'
                    : 'border-gd-line bg-gd-panel text-gd-fg-muted hover:border-gd-line-strong hover:bg-gd-raised hover:text-gd-fg',
                )}
              >
                <span className={cn('h-2 w-2 shrink-0 rounded-full', CATEGORY_DOT[disp.category] ?? 'bg-gd-fg-subtle')} aria-hidden />
                <span className="min-w-0 flex-1 truncate">{disp.label}</span>
                {isSelected ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-gd-accent-text" aria-hidden />
                ) : disp.hotkey ? (
                  <kbd className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-[5px] border border-gd-line-strong bg-gd-raised px-1 font-sans text-[11px] font-medium text-gd-fg-subtle">
                    {disp.hotkey}
                  </kbd>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Callback date picker */}
        <AnimatePresence initial={false}>
          {showCallback && (
            <motion.div
              key="callback"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden px-4"
            >
              <div className="mb-3 rounded-gd-lg border border-gd-line bg-gd-raised p-3">
                <p className="mb-2 flex items-center gap-2 text-[12.5px] font-semibold text-gd-fg">
                  <Calendar className="h-3.5 w-3.5 text-gd-fg-subtle" aria-hidden />
                  Schedule callback
                </p>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {callbackOptions.map((opt) => (
                    <QuickPick key={opt.label} label={opt.label} active={callbackPick === opt.label} onClick={() => { setCallbackAt(opt.value()); setCallbackPick(opt.label); }} />
                  ))}
                </div>
                <input
                  type="datetime-local"
                  aria-label="Callback date and time"
                  value={callbackAt ? new Date(callbackAt).toISOString().slice(0, 16) : ''}
                  onChange={(e) => { setCallbackAt(e.target.value ? new Date(e.target.value).toISOString() : ''); setCallbackPick(null); }}
                  className="dash-input h-9 w-full px-3"
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Meeting date picker */}
        <AnimatePresence initial={false}>
          {showMeeting && (
            <motion.div
              key="meeting"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden px-4"
            >
              <div className="mb-3 rounded-gd-lg border border-gd-line bg-gd-raised p-3">
                <p className="mb-2 flex items-center gap-2 text-[12.5px] font-semibold text-gd-fg">
                  <Calendar className="h-3.5 w-3.5 text-gd-fg-subtle" aria-hidden />
                  Meeting date and time
                </p>
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {meetingOptions.map((opt) => (
                    <QuickPick key={opt.label} label={opt.label} active={meetingPick === opt.label} onClick={() => { setMeetingAt(opt.value()); setMeetingPick(opt.label); }} />
                  ))}
                </div>
                <input
                  type="datetime-local"
                  aria-label="Meeting date and time"
                  value={meetingAt ? new Date(meetingAt).toISOString().slice(0, 16) : ''}
                  onChange={(e) => { setMeetingAt(e.target.value ? new Date(e.target.value).toISOString() : ''); setMeetingPick(null); }}
                  className="dash-input h-9 w-full px-3"
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Notes + recent context */}
        <div className="px-4 pb-4">
          {recentNote && (
            <div className="mb-2 flex items-start gap-2 rounded-gd-md border border-gd-line bg-gd-raised p-2.5">
              <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gd-fg-subtle" aria-hidden />
              <p className="line-clamp-3 whitespace-pre-line text-[12px] leading-relaxed text-gd-fg-muted">{recentNote}</p>
            </div>
          )}
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            aria-label="Call notes"
            placeholder="Recap, objections, next steps…"
            rows={2}
            className="dash-input w-full resize-none px-3 py-2 leading-relaxed"
          />
        </div>

        {/* Submit */}
        <div className="flex items-center justify-between gap-3 border-t border-gd-line bg-gd-sunken px-4 py-3">
          <p className="hidden text-[12px] text-gd-fg-subtle sm:block">
            <kbd className="rounded-[4px] border border-gd-line-strong bg-gd-raised px-1 font-sans text-[11px]">1</kbd>
            –
            <kbd className="rounded-[4px] border border-gd-line-strong bg-gd-raised px-1 font-sans text-[11px]">{maxHotkey || 8}</kbd>
            {' '}to pick,{' '}
            <kbd className="rounded-[4px] border border-gd-line-strong bg-gd-raised px-1 font-sans text-[11px]">Enter</kbd>
            {' '}to save
          </p>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!selected}
            className="dash-btn-primary h-9 w-full sm:w-auto"
          >
            {selected ? `Save · ${selectedDisposition?.label ?? selected}` : 'Choose an outcome'}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
