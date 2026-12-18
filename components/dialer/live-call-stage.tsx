'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { PhoneOff } from 'lucide-react';
import { getAvatarGradient, getInitials } from '@/lib/dialer/avatar-color';
import { CallerWaveform } from './caller-waveform';
import { ActionDock } from './action-dock';
import { cn } from '@/lib/utils';
import type { LeadRecord } from '@/lib/dialer/dialer-types';
import { useWorkspace } from '@/contexts/workspace-context';

interface LiveCallStageProps {
  lead: LeadRecord;
  callStatus: string;
  isMuted: boolean;
  isOnHold: boolean;
  onToggleMute: () => void;
  onToggleHold: () => void;
  onDropVoicemail: () => void;
  onOpenKeypad: () => void;
  onEndCall: () => void;
  callDbId?: string | null;
}

function formatPhone(phone: string): string {
  const d = phone.replace(/\D/g, '');
  if (d.length === 11 && d[0] === '1') return `+1 (${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  return phone;
}

function useCallTimer(active: boolean) {
  const [seconds, setSeconds] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval>>(undefined);

  useEffect(() => {
    if (active) {
      setSeconds(0);
      intervalRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } else {
      clearInterval(intervalRef.current);
    }
    return () => clearInterval(intervalRef.current);
  }, [active]);

  const m = Math.floor(seconds / 60).toString().padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return { formatted: `${m}:${s}`, seconds };
}

export function LiveCallStage({
  lead, callStatus, isMuted, isOnHold, onToggleMute, onToggleHold,
  onDropVoicemail, onOpenKeypad, onEndCall, callDbId,
}: LiveCallStageProps) {
  const { apiFetch } = useWorkspace();
  const reduce = useReducedMotion();
  const isConnected = callStatus === 'active';
  const { formatted } = useCallTimer(isConnected);
  const gradient = getAvatarGradient(lead.id);
  const [noteOpen, setNoteOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const saveDebounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Auto-save notes
  useEffect(() => {
    if (!callDbId || !notes.trim()) return;
    clearTimeout(saveDebounceRef.current);
    saveDebounceRef.current = setTimeout(async () => {
      try {
        await apiFetch(`/api/calls/${callDbId}/notes`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notes }),
        });
        setSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      } catch { /* silent */ }
    }, 800);
    return () => clearTimeout(saveDebounceRef.current);
  }, [notes, callDbId, apiFetch]);

  const phase = isOnHold ? 'On hold' : isConnected ? 'Connected' : callStatus === 'connecting' ? 'Connecting' : 'Ringing';
  const phaseTone = isOnHold ? 'warn' : isConnected ? 'success' : 'info';
  const subtitle = [lead.title, lead.company].filter(Boolean).join(' · ');

  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduce ? undefined : { opacity: 0, y: -4 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="relative flex min-h-full flex-col items-center px-4 pb-20 pt-6 sm:px-8 lg:pb-24 lg:pt-10"
    >
      {/* Screen-reader call-phase announcer (updates only on phase change) */}
      <span className="sr-only" role="status">
        {isOnHold ? 'Call on hold' : isConnected ? 'Call connected' : `Call ${callStatus}`}
      </span>

      <div className="w-full max-w-[600px] space-y-3">
        {/* Call card: status + lead identity + timer */}
        <section
          aria-label="Active call"
          className={cn(
            'overflow-hidden rounded-gd-xl border bg-gd-panel shadow-gd-2',
            phaseTone === 'success' ? 'border-gd-success/30' : phaseTone === 'warn' ? 'border-gd-warn/35' : 'border-gd-line-strong',
          )}
        >
          <div className="flex items-center justify-between gap-3 border-b border-gd-line px-5 py-3">
            <span
              className={cn(
                'inline-flex items-center gap-2 text-[13px] font-semibold',
                phaseTone === 'success' ? 'text-gd-success' : phaseTone === 'warn' ? 'text-gd-warn' : 'text-gd-info',
              )}
            >
              {phaseTone === 'success' ? (
                <span className="dash-live-dot" aria-hidden />
              ) : (
                <span className={cn('h-2 w-2 rounded-full', phaseTone === 'warn' ? 'bg-gd-warn' : 'bg-gd-info animate-pulse motion-reduce:animate-none')} aria-hidden />
              )}
              {phase}
            </span>
            <div className="flex items-center gap-2">
              {isRecording && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-gd-danger/30 bg-gd-danger-soft px-2 py-0.5 text-[11px] font-semibold text-gd-danger">
                  <span className="h-1.5 w-1.5 rounded-full bg-gd-danger" aria-hidden />
                  Recording
                </span>
              )}
              <span
                className="font-mono text-[22px] font-medium leading-none tabular-nums tracking-tight text-gd-fg"
                aria-label={`Call duration ${formatted}`}
              >
                {formatted}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 px-5 py-5">
            <div
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-lg font-semibold text-gd-fg"
              style={{ background: gradient.css }}
              aria-hidden
            >
              {getInitials(lead.name)}
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="truncate font-display text-[26px] font-semibold leading-tight tracking-[-0.02em] text-gd-fg">
                {lead.name}
              </h1>
              {subtitle && <p className="mt-0.5 truncate text-[14px] text-gd-fg-muted">{subtitle}</p>}
              <p className="mt-1 font-mono text-[13px] tabular-nums text-gd-fg-subtle">{formatPhone(lead.phone)}</p>
            </div>
          </div>

          <div className="border-t border-gd-line bg-gd-sunken/60 px-5 py-2">
            <CallerWaveform active={isConnected && !isOnHold} />
          </div>
        </section>

        {/* Controls */}
        <ActionDock
          isMuted={isMuted}
          isOnHold={isOnHold}
          isRecording={isRecording}
          onToggleMute={onToggleMute}
          onToggleHold={onToggleHold}
          onOpenNotes={() => setNoteOpen((p) => !p)}
          onDropVoicemail={onDropVoicemail}
          onOpenKeypad={onOpenKeypad}
          onToggleRecord={callDbId ? async () => {
            try {
              const action = isRecording ? 'record_stop' : 'record_start';
              const res = await apiFetch(`/api/calls/${callDbId}/record`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action }),
              });
              if (res.ok) setIsRecording((r) => !r);
            } catch { /* silent */ }
          } : undefined}
        />

        {/* Notes */}
        <AnimatePresence initial={false}>
          {noteOpen && (
            <motion.div
              initial={reduce ? false : { height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={reduce ? undefined : { height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <label className="block rounded-gd-lg border border-gd-line bg-gd-panel shadow-gd-1 focus-within:border-gd-accent focus-within:shadow-[0_0_0_3px_var(--gd-accent-soft)]">
                <span className="flex items-center justify-between px-3.5 pt-2.5 text-[12px] font-medium text-gd-fg-subtle">
                  Call notes
                  {savedAt && <span className="font-normal">Saved {savedAt}</span>}
                </span>
                <textarea
                  autoFocus
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="What did you learn? Notes save automatically."
                  rows={4}
                  className="w-full resize-none bg-transparent px-3.5 pb-3 pt-1.5 text-[14px] leading-relaxed text-gd-fg placeholder:text-gd-fg-subtle focus:outline-none"
                />
              </label>
            </motion.div>
          )}
        </AnimatePresence>

        {/* End call */}
        <button
          type="button"
          onClick={onEndCall}
          className="flex h-12 w-full items-center justify-center gap-2.5 rounded-gd-lg bg-gd-danger-fill text-[15px] font-semibold text-white shadow-gd-1 outline-none transition-[filter,transform] duration-150 hover:brightness-110 active:scale-[0.99] focus-visible:shadow-[var(--gd-ring)]"
          aria-label="End call"
          aria-keyshortcuts="Space"
        >
          <PhoneOff className="h-[18px] w-[18px]" aria-hidden />
          End call
          <kbd className="ml-1 hidden rounded-[4px] border border-gd-line-strong px-1.5 font-sans text-[11px] font-medium text-gd-fg [@media(pointer:fine)]:inline">
            Space
          </kbd>
        </button>
      </div>
    </motion.div>
  );
}
