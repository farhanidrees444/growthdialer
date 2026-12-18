'use client';

import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Keyboard } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ShortcutHintsProps {
  /** True while a call is live/ringing/connecting. */
  isLive: boolean;
  /** True while a power-dial session is running. */
  powerActive?: boolean;
  onOpenShortcuts: () => void;
}

const IDLE_HINTS = [
  { key: 'Space', label: 'Call' },
  { key: 'D', label: 'Dialpad' },
  { key: '/', label: 'Search' },
  { key: 'P', label: 'Power dial' },
];

const LIVE_HINTS = [
  { key: 'M', label: 'Mute' },
  { key: 'O', label: 'Hold' },
  { key: 'V', label: 'Voicemail' },
  { key: 'K', label: 'Keypad' },
  { key: 'Space', label: 'End' },
];

/**
 * Mission-control shortcut rail — contextual hints that follow the exact
 * shortcuts wired in useDialerHotkeys. Passive display only; no behavior.
 */
export function ShortcutHints({ isLive, powerActive = false, onOpenShortcuts }: ShortcutHintsProps) {
  const reduce = useReducedMotion();
  const hints = isLive ? LIVE_HINTS : IDLE_HINTS;

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={isLive ? 'live' : 'idle'}
        initial={reduce ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduce ? undefined : { opacity: 0, y: 6 }}
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 hidden justify-center pb-3 lg:flex"
      >
        <div className={cn('pointer-events-auto flex items-center gap-3 rounded-full border py-1.5 pl-3 pr-1.5 backdrop-blur-xl', 'border-gd-line bg-gd-canvas shadow-gd-2')} role="note" aria-label="Keyboard shortcut hints">
          <span className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.18em] text-gd-fg-subtle" aria-hidden>
            <Keyboard className="h-3 w-3" />
            Keys
          </span>
          <span className={cn('h-3 w-px', 'bg-gd-line')} aria-hidden />
          <div className="flex items-center gap-2.5" aria-hidden>
            {hints.map((h) => (
              <span key={`${h.key}-${h.label}`} className="flex items-center gap-1.5">
                <kbd className="dash-kbd">{h.key}</kbd>
                <span className={cn('text-[11px]', 'text-gd-fg-muted')}>{h.label}</span>
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={onOpenShortcuts}
            className={cn('dash-press rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors hover:border-gd-accent-line', 'border-gd-line bg-gd-hover text-gd-fg-muted hover:text-gd-fg')}
            aria-label="Open all keyboard shortcuts"
            title="All shortcuts (?)"
          >
            ?
          </button>
          {powerActive && (
            <span className="flex items-center gap-1.5 rounded-full border border-gd-info/30 bg-gd-info-soft px-2.5 py-1 text-[11px] font-semibold text-gd-info">
              <span className="dash-live-dot" />
              Power session
            </span>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
