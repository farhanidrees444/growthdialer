'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Keyboard, Flame } from 'lucide-react';
import { usePlan } from '@/lib/plan/use-plan';
import { UpgradePrompt } from '@/lib/plan/upgrade-prompt';

interface CallDot {
  id: string;
  leadName: string;
  disposition: string | null;
  time: string;
}

interface TodayStats {
  calls: number;
  connects: number;
  meetings: number;
  streak: number;
}

type PhoneStatus = 'idle' | 'initializing' | 'ready' | 'error';

interface HeaderStripProps {
  stats: TodayStats;
  callStatus: string;
  phoneStatus?: PhoneStatus;
  voiceError?: string | null;
  /** Inbound PSTN ringing the browser — not an active outbound call. */
  inboundPreAnswer?: boolean;
  callTimer?: string;
  activeLeadName?: string;
  todayCalls: CallDot[];
  onOpenShortcuts: () => void;
  onReconnect?: () => void;
  onDotClick?: (callId: string) => void;
}

export function HeaderStrip({
  stats,
  callStatus,
  phoneStatus = 'idle',
  voiceError = null,
  inboundPreAnswer = false,
  callTimer,
  activeLeadName,
  todayCalls,
  onOpenShortcuts,
  onReconnect,
  onDotClick,
}: HeaderStripProps) {
  const [statsExpanded, setStatsExpanded] = useState(false);
  const { can } = usePlan();
  const canAiScore = can('ai_call_scoring');
  const isLive =
    !inboundPreAnswer
    && (callStatus === 'active' || callStatus === 'connecting' || callStatus === 'ringing' || callStatus === 'held');
  const isIncoming = inboundPreAnswer;
  const goal = Math.max(todayCalls.length, 12);
  const progress = Math.min(100, (todayCalls.length / goal) * 100);
  const statItems = [
    { label: 'Calls', value: stats.calls },
    { label: 'Connects', value: stats.connects },
    { label: 'Meetings', value: stats.meetings },
  ];

  const pill = 'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium';

  return (
    <header
      className="relative flex h-14 flex-shrink-0 items-center gap-4 border-b border-gd-line bg-gd-canvas px-4"
      aria-label="Dialer session"
    >
      {/* Today */}
      <div className="flex flex-shrink-0 items-center gap-4">
        <dl
          className="hidden items-center gap-4 sm:flex"
          aria-label="Today's activity"
        >
          {statItems.map((item) => (
            <div key={item.label} className="flex items-baseline gap-1.5">
              <dd className="text-[15px] font-semibold tabular-nums text-gd-fg">{item.value}</dd>
              <dt className="text-[12px] text-gd-fg-subtle">{item.label}</dt>
            </div>
          ))}
        </dl>
        <button
          type="button"
          className="flex text-[13px] tabular-nums text-gd-fg-muted sm:hidden"
          onClick={() => setStatsExpanded((p) => !p)}
          aria-expanded={statsExpanded}
          aria-label="Today's activity"
        >
          {stats.calls} · {stats.connects} · {stats.meetings}
        </button>

        {stats.streak > 0 && (
          <span className={`${pill} border-gd-line bg-gd-panel tabular-nums text-gd-fg-muted`} title="Day streak">
            <Flame className="h-3.5 w-3.5 text-gd-warn" aria-hidden /> {stats.streak}
            <span className="sr-only">day streak</span>
          </span>
        )}

        <div className="group relative hidden md:block">
          <span className={`${pill} border-gd-line bg-gd-panel text-gd-fg-muted`}>
            AI scoring
            <span className={canAiScore ? 'text-gd-success' : 'text-gd-fg-subtle'}>{canAiScore ? 'On' : 'Locked'}</span>
          </span>
          {!canAiScore && (
            <div className="pointer-events-none absolute left-0 top-[calc(100%+0.5rem)] z-50 w-72 opacity-0 transition-opacity group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100">
              <UpgradePrompt
                feature="ai_call_scoring"
                title="Unlock AI scoring"
                description="Growth adds call scoring, summaries, and coaching signals."
              />
            </div>
          )}
        </div>
      </div>

      {/* Session progress: one tick per call today */}
      <div className="flex min-w-0 flex-1 items-center justify-center">
        <div className="hidden w-full max-w-sm items-center gap-3 lg:flex">
          <div
            className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-gd-line"
            role="progressbar"
            aria-label="Calls toward today's pace"
            aria-valuemin={0}
            aria-valuemax={goal}
            aria-valuenow={todayCalls.length}
          >
            <motion.div
              className="absolute inset-y-0 left-0 rounded-full bg-gd-accent"
              initial={false}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            />
            <div className="absolute inset-0 grid grid-cols-12">
              {Array.from({ length: 12 }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  disabled={!todayCalls[i]}
                  onClick={() => todayCalls[i]?.id && onDotClick?.(todayCalls[i].id)}
                  className="relative outline-none focus-visible:shadow-[var(--gd-ring)] disabled:cursor-default"
                  title={todayCalls[i] ? `${todayCalls[i].leadName} · ${todayCalls[i].time}` : undefined}
                  aria-label={todayCalls[i] ? `Open call with ${todayCalls[i].leadName}` : `No call yet in slot ${i + 1}`}
                >
                  {i > 0 && <span className="absolute inset-y-0 left-0 w-px bg-gd-canvas" aria-hidden />}
                </button>
              ))}
            </div>
          </div>
          <span className="shrink-0 text-[12px] tabular-nums text-gd-fg-subtle">
            {todayCalls.length}/{goal}
          </span>
        </div>
      </div>

      {/* Line status */}
      <div className="flex flex-shrink-0 items-center gap-1.5" role="status" aria-live="polite">
        {isIncoming ? (
          <span className={`${pill} border-gd-info/30 bg-gd-info-soft text-gd-info`}>
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-gd-info motion-reduce:animate-none" aria-hidden />
            Incoming call
          </span>
        ) : isLive ? (
          <span className={`${pill} border-gd-success/30 bg-gd-success-soft text-gd-success`}>
            <span className="dash-live-dot" aria-hidden />
            <span className="font-mono tabular-nums">{callTimer ?? 'On call'}</span>
            {activeLeadName && <span className="hidden max-w-[12rem] truncate text-gd-fg-muted lg:inline">· {activeLeadName}</span>}
          </span>
        ) : phoneStatus === 'error' ? (
          <button
            type="button"
            onClick={onReconnect}
            className={`${pill} max-w-[min(18rem,40vw)] border-gd-danger/30 bg-gd-danger-soft text-gd-danger outline-none hover:brightness-110 focus-visible:shadow-[var(--gd-ring)]`}
            title={voiceError ?? 'Reconnect voice service'}
          >
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-gd-danger" aria-hidden />
            <span className="truncate">Line offline · Reconnect</span>
          </button>
        ) : phoneStatus === 'initializing' || phoneStatus === 'idle' ? (
          <span className={`${pill} border-gd-line bg-gd-panel text-gd-fg-muted`}>
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-gd-info motion-reduce:animate-none" aria-hidden />
            Connecting line…
          </span>
        ) : (
          <span className={`${pill} border-gd-line bg-gd-panel text-gd-fg-muted`}>
            <span className="h-1.5 w-1.5 rounded-full bg-gd-success" aria-hidden />
            Line ready
          </span>
        )}

        <button
          type="button"
          onClick={onOpenShortcuts}
          className="flex h-8 w-8 items-center justify-center rounded-gd-md text-gd-fg-subtle outline-none transition-colors hover:bg-gd-hover hover:text-gd-fg focus-visible:shadow-[var(--gd-ring)]"
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts  ?"
        >
          <Keyboard className="h-4 w-4" />
        </button>
      </div>

      <AnimatePresence>
        {statsExpanded && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="absolute left-4 top-14 z-50 rounded-gd-md border border-gd-line-strong bg-gd-overlay p-3 text-xs text-gd-fg-muted shadow-gd-3 sm:hidden"
            onClick={() => setStatsExpanded(false)}
          >
            {stats.calls} calls · {stats.connects} connects · {stats.meetings} meetings
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
