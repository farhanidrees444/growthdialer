'use client';

import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Phone, Sparkles, Upload, Zap } from 'lucide-react';
import { useLeads } from '@/contexts/leads-context';
import { useSiteTheme } from '@/components/theme/site-theme';
import { cn } from '@/lib/utils';

interface DashboardHeroProps {
  greeting: string;
  firstName: string;
  dateStr: string;
  /** Slim greeting only — used while the activation checklist is the page hero. */
  compact?: boolean;
}

const EASE = [0.22, 1, 0.36, 1] as const;

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.09, delayChildren: 0.08 } },
};

const item = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE } },
};

const MINI_CARDS = [
  { icon: Sparkles, label: 'AI summaries', value: 'Auto after calls', accent: 'violet', live: false },
  { icon: Zap, label: 'Power dialer', value: 'Queue ready', accent: 'cyan', live: false },
  { icon: Phone, label: 'Inbound', value: 'Browser ringing', accent: 'emerald', live: true },
] as const;

const ACCENT_TILE: Record<string, string> = {
  violet: 'bg-gd-accent-soft text-violet-600',
  cyan: 'bg-gd-info-soft text-cyan-600',
  emerald: 'bg-gd-success-soft text-emerald-600',
};

const ACCENT_TILE_DARK: Record<string, string> = {
  violet: 'bg-gd-accent-soft text-gd-accent-text',
  cyan: 'bg-gd-info-soft text-gd-info',
  emerald: 'bg-gd-success-soft text-gd-success',
};

export function DashboardHero({ greeting, firstName, dateStr, compact = false }: DashboardHeroProps) {
  const reduce = useReducedMotion();
  const { setImportOpen } = useLeads();
  const { isDark } = useSiteTheme();

  return (
    <motion.div
      variants={container}
      initial={reduce ? false : 'hidden'}
      animate="show"
      className="relative px-4 pb-4 pt-5 lg:px-6 lg:pb-5 lg:pt-6"
    >
      {compact ? (
        <motion.div variants={item} className="px-1">
          <h1 className={cn('text-2xl font-light tracking-[-0.04em] sm:text-3xl', 'text-gd-fg')}>
            {greeting}
            {firstName ? ', ' : ''}
            <span className="font-semibold">{firstName}</span>
          </h1>
          <p className={cn('mt-1 text-sm', 'text-gd-fg-muted')}>
            {dateStr}. Let’s get you to your first live call.
          </p>
        </motion.div>
      ) : (
      <div
        className={cn(
          'relative overflow-hidden rounded-[1.75rem] border p-5 backdrop-blur-xl lg:p-6',
          isDark
            ? 'border-gd-line bg-[linear-gradient(135deg,rgba(24,24,27,0.88),rgba(9,9,11,0.72)_48%,rgba(88,28,135,0.16))] shadow-gd-2'
            : 'border-zinc-950/[0.07] bg-[linear-gradient(135deg,#ffffff_0%,#fafaff_42%,#f3f0ff_78%,#eefbff_100%)] shadow-gd-2',
        )}
      >
        {/* fine grid */}
        <div
          aria-hidden
          className={cn(
            'pointer-events-none absolute inset-0 bg-[size:auto,auto,72px_72px,72px_72px]',
            isDark
              ? 'bg-[radial-gradient(circle_at_12%_12%,rgba(139,92,246,0.28),transparent_30%),radial-gradient(circle_at_88%_10%,rgba(6,182,212,0.16),transparent_34%),linear-gradient(90deg,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(rgba(255,255,255,0.035)_1px,transparent_1px)]'
              : 'bg-[radial-gradient(circle_at_10%_8%,rgba(139,92,246,0.16),transparent_34%),radial-gradient(circle_at_90%_6%,rgba(6,182,212,0.14),transparent_36%),radial-gradient(circle_at_50%_110%,rgba(16,185,129,0.08),transparent_40%),linear-gradient(90deg,rgba(9,9,11,0.045)_1px,transparent_1px),linear-gradient(rgba(9,9,11,0.035)_1px,transparent_1px)]',
          )}
        />
        {/* drifting ambient orbs — same motion on desktop + mobile */}
        <div
          aria-hidden
          className={cn(
            'hero-orb-a pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full blur-3xl',
            'bg-gd-accent-soft',
          )}
        />
        <div
          aria-hidden
          className={cn(
            'hero-orb-b pointer-events-none absolute -left-20 bottom-0 h-52 w-52 rounded-full blur-3xl',
            'bg-gd-info-soft',
          )}
        />
        {/* animated shine sweep across the top hairline */}
        <div aria-hidden className="pointer-events-none absolute inset-x-8 top-0 h-px overflow-hidden">
          <div
            className={cn(
              'h-full w-1/3 bg-gradient-to-r from-transparent to-transparent',
              isDark ? 'via-violet-300/50' : 'via-violet-500/40',
              'hero-shine',
            )}
          />
        </div>
        <div
          className={cn(
            'pointer-events-none absolute bottom-0 left-1/3 h-px w-1/2 bg-gradient-to-r from-transparent to-transparent',
            isDark ? 'via-cyan-300/40' : 'via-violet-400/50',
          )}
          aria-hidden
        />

        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <motion.div
              variants={item}
              className={cn(
                'mb-4 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em]',
                'border-gd-line bg-gd-hover text-gd-fg-muted',
              )}
            >
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-gd-2" />
              </span>
              Revenue command center
            </motion.div>
            <motion.h1
              variants={item}
              className={cn(
                'text-[clamp(2rem,4vw,3.75rem)] font-light leading-[0.98] tracking-[-0.055em]',
                'text-gd-fg',
              )}
            >
              {greeting}
              {firstName ? ', ' : ''}
              <span
                className={cn(
                  'hero-name-pan bg-gradient-to-r bg-clip-text font-semibold text-transparent',
                  isDark
                    ? 'from-white via-violet-100 to-cyan-200'
                    : 'from-violet-700 via-fuchsia-600 to-cyan-600',
                )}
              >
                {firstName}
              </span>
            </motion.h1>
            <motion.p
              variants={item}
              className={cn(
                'mt-3 max-w-2xl text-sm leading-relaxed sm:text-[15px]',
                'text-gd-fg-muted',
              )}
            >
              {dateStr}. Your calls, leads, recordings, number health, and next actions are ready in one premium control room.
            </motion.p>
            {!reduce && (
              <motion.div
                aria-hidden
                variants={item}
                className={cn(
                  'mt-5 h-px max-w-[260px] bg-gradient-to-r to-transparent',
                  isDark ? 'from-violet-400/70 via-cyan-300/40' : 'from-violet-500/60 via-cyan-500/40',
                )}
                style={{ transformOrigin: 'left' }}
              />
            )}
          </div>

          <motion.div variants={item} className="flex flex-wrap gap-2 lg:justify-end">
            <Link
              href="/dialer"
              className={
                isDark
                  ? 'group inline-flex min-h-10 items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-gd-fg-subtle shadow-gd-2 transition hover:bg-zinc-100'
                  : 'group inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#09090b] px-3.5 py-2 text-xs font-bold text-white shadow-[0_10px_30px_rgba(9,9,11,0.25)] transition hover:bg-[#27272a] hover:shadow-[0_14px_36px_rgba(9,9,11,0.3)]'
              }
            >
              <Phone className="h-4 w-4" />
              Start dialing
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className={cn(
                'inline-flex min-h-10 items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition',
                'border-gd-line-strong bg-gd-hover text-gd-fg hover:border-gd-accent-line hover:bg-gd-line',
              )}
            >
              <Upload className={cn('h-4 w-4', 'text-gd-accent-text')} />
              Import leads
            </button>
          </motion.div>
        </div>

        <div className="relative mt-6 grid gap-2.5 sm:grid-cols-3">
          {MINI_CARDS.map(({ icon: Icon, label, value, accent, live }) => (
            <motion.div
              key={label}
              variants={item}
              whileHover={reduce ? undefined : { y: -3 }}
              transition={{ duration: 0.2 }}
              className={cn(
                'group rounded-2xl border p-4 backdrop-blur-md transition-shadow',
                'border-gd-line bg-gd-sunken hover:border-gd-line-strong hover:shadow-gd-2',
              )}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-xl',
                    isDark ? ACCENT_TILE_DARK[accent] : ACCENT_TILE[accent],
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <p className={cn('text-[11px] font-semibold uppercase tracking-[0.13em]', 'text-gd-fg-muted')}>
                  {label}
                </p>
                {live && (
                  <span className="relative ml-auto flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                  </span>
                )}
              </div>
              <p className={cn('mt-2.5 text-sm font-semibold', 'text-gd-fg')}>
                {value}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
      )}
    </motion.div>
  );
}
