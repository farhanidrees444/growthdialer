'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  ArrowRight, Check, ChevronDown, ClipboardCheck, FlaskConical, Hash, Loader2, Mic, Phone, Rocket, Upload, X,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
  ACTIVATION_STEP_ORDER,
  dismissActivationChecklist,
  type ActivationProgress,
  type ActivationStepId,
} from '@/hooks/use-activation-progress';
import { useActivationDismissed, useLikelyAreaCode } from '@/hooks/use-onboarding-client-state';
import { useLeads } from '@/contexts/leads-context';
import { useWorkspace } from '@/contexts/workspace-context';
import { useSiteTheme } from '@/components/theme/site-theme';
import { MicCheckDialog } from '@/components/onboarding/mic-check';
import { numbersPurchaseHref } from '@/lib/onboarding/area-code';
import { insertSampleLeads } from '@/lib/onboarding/sample-leads';

const STEP_META: Record<ActivationStepId, { title: string; description: string; icon: typeof Upload }> = {
  phone_number: {
    title: 'Get a number',
    description: 'Pick a local caller ID so prospects see a familiar area code.',
    icon: Hash,
  },
  import_leads: {
    title: 'Import leads',
    description: 'Upload a CSV with name and phone columns, or explore the dialer with a sample list first.',
    icon: Upload,
  },
  mic_check: {
    title: 'Test your microphone',
    description: 'A quick level check so prospects can hear you clearly.',
    icon: Mic,
  },
  first_call: {
    title: 'Make your first call',
    description: 'Open the dialer with your list loaded and press Call.',
    icon: Phone,
  },
  first_disposition: {
    title: 'Log the outcome',
    description: 'Save a disposition after the call — it powers metrics, follow-ups and call analysis.',
    icon: ClipboardCheck,
  },
};

const FIRST_CALL_HREF = '/dialer?start=first-call';

export function ActivationChecklist({ progress }: { progress: ActivationProgress }) {
  const { loading, steps, completedCount, totalSteps, leadCount, sampleLeadCount, refresh } = progress;
  const { importOpen, setImportOpen, refresh: refreshLeads } = useLeads();
  const { apiFetch } = useWorkspace();
  const { isDark } = useSiteTheme();
  const reduce = useReducedMotion();
  const dismissed = useActivationDismissed();
  const likely = useLikelyAreaCode();
  const baseId = useId();

  const [openStep, setOpenStep] = useState<ActivationStepId | null>(null);
  const [micOpen, setMicOpen] = useState(false);
  const [sampleBusy, setSampleBusy] = useState(false);

  // Re-read progress when the CSV import dialog closes or the tab regains focus
  // (e.g. after buying a number in another tab).
  const prevImportOpen = useRef(importOpen);
  useEffect(() => {
    if (prevImportOpen.current && !importOpen) refresh();
    prevImportOpen.current = importOpen;
  }, [importOpen, refresh]);
  useEffect(() => {
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refresh]);

  const allDone = completedCount === totalSteps;
  if (dismissed || allDone || loading) return null;

  const firstIncomplete = ACTIVATION_STEP_ORDER.find((id) => !steps[id]) ?? null;
  const activeStep = openStep && !steps[openStep] ? openStep : firstIncomplete;
  const pct = Math.round((completedCount / totalSteps) * 100);
  const minutesLeft = Math.max(1, totalSteps - completedCount);
  const onlySampleLeads = leadCount > 0 && leadCount === sampleLeadCount;

  async function handleUseSamples() {
    setSampleBusy(true);
    try {
      const inserted = await insertSampleLeads(apiFetch);
      toast.success(
        inserted > 0
          ? `Added ${inserted} sample leads — fictional numbers, safe to explore`
          : 'Sample leads are already in your list',
      );
      refreshLeads();
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add the sample list');
    } finally {
      setSampleBusy(false);
    }
  }

  const primaryBtn = cn(
    'inline-flex min-h-10 items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70 focus-visible:ring-offset-2',
    isDark
      ? 'bg-white text-zinc-950 shadow-[0_0_30px_rgba(255,255,255,0.10)] hover:bg-zinc-100 focus-visible:ring-offset-zinc-950'
      : 'bg-zinc-950 text-white shadow-[0_10px_30px_rgba(9,9,11,0.2)] hover:bg-zinc-800 focus-visible:ring-offset-white',
  );
  const secondaryBtn = cn(
    'inline-flex min-h-10 items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition disabled:opacity-60',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/70',
    isDark
      ? 'border-white/[0.10] bg-white/[0.05] text-zinc-200 hover:border-violet-400/35 hover:bg-white/[0.08]'
      : 'border-zinc-950/10 bg-white text-zinc-700 shadow-sm hover:border-violet-500/30 hover:bg-violet-50/60',
  );
  const muted = isDark ? 'text-slate-400' : 'text-zinc-500';
  const note = cn('text-xs leading-relaxed', isDark ? 'text-slate-500' : 'text-zinc-500');

  function renderActions(id: ActivationStepId) {
    switch (id) {
      case 'phone_number':
        return (
          <>
            <div className="flex flex-wrap gap-2">
              <Link href={numbersPurchaseHref(likely)} className={primaryBtn}>
                {likely ? `Find a ${likely.areaCode} number` : 'Find a number'}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
            <p className={note}>
              {likely
                ? `We’ll search ${likely.label} (${likely.areaCode}) numbers based on your timezone. You choose a number and confirm before anything is purchased.`
                : 'You choose a number and confirm before anything is purchased.'}
            </p>
          </>
        );
      case 'import_leads':
        return (
          <>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setImportOpen(true)} className={primaryBtn}>
                <Upload className="h-4 w-4" aria-hidden />
                Import CSV
              </button>
              <button type="button" onClick={() => void handleUseSamples()} disabled={sampleBusy} className={secondaryBtn}>
                {sampleBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <FlaskConical className="h-4 w-4" aria-hidden />}
                Use sample list
              </button>
            </div>
            <p className={note}>
              The sample list adds 3 practice leads with fictional numbers. They’re clearly labelled and can’t be dialed.
            </p>
          </>
        );
      case 'mic_check':
        return (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setMicOpen(true)} className={primaryBtn}>
              <Mic className="h-4 w-4" aria-hidden />
              Test microphone
            </button>
          </div>
        );
      case 'first_call':
        return (
          <>
            <div className="flex flex-wrap gap-2">
              <Link href={FIRST_CALL_HREF} className={primaryBtn}>
                <Phone className="h-4 w-4" aria-hidden />
                Open dialer
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              {onlySampleLeads && (
                <button type="button" onClick={() => setImportOpen(true)} className={secondaryBtn}>
                  <Upload className="h-4 w-4" aria-hidden />
                  Import real leads
                </button>
              )}
            </div>
            {onlySampleLeads && (
              <p className={note}>
                Your list only has sample leads, which can’t be dialed. Import real leads, or use the dialpad to call your own phone as a test.
              </p>
            )}
            {!steps.phone_number && (
              <p className={note}>You’ll need a caller ID before the call can connect.</p>
            )}
          </>
        );
      case 'first_disposition':
        return (
          <div className="flex flex-wrap gap-2">
            <Link href="/dialer" className={primaryBtn}>
              Open dialer
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        );
    }
  }

  return (
    <motion.section
      aria-labelledby={`${baseId}-title`}
      initial={reduce ? false : { opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="mx-4 mb-4 lg:mx-6"
    >
      <div
        className={cn(
          'relative overflow-hidden rounded-[1.75rem] border backdrop-blur-xl',
          isDark
            ? 'border-white/[0.08] bg-[linear-gradient(135deg,rgba(39,39,42,0.7),rgba(9,9,11,0.72)_56%,rgba(6,182,212,0.08))] shadow-[0_24px_90px_rgba(0,0,0,0.36)]'
            : 'border-zinc-950/[0.07] bg-[linear-gradient(135deg,#ffffff_0%,#fbfbff_55%,#f0fafb_100%)] shadow-[0_24px_70px_rgba(8,145,178,0.09),0_2px_8px_rgba(9,9,11,0.05)]',
        )}
      >
        <div
          className={cn(
            'pointer-events-none absolute inset-0',
            isDark
              ? 'bg-[radial-gradient(circle_at_10%_0%,rgba(139,92,246,0.18),transparent_34%),radial-gradient(circle_at_88%_18%,rgba(6,182,212,0.12),transparent_32%)]'
              : 'bg-[radial-gradient(circle_at_10%_0%,rgba(139,92,246,0.10),transparent_34%),radial-gradient(circle_at_88%_18%,rgba(6,182,212,0.10),transparent_32%)]',
          )}
          aria-hidden
        />

        {/* Header */}
        <div className={cn('relative flex items-start gap-4 border-b px-5 py-5 sm:px-6', isDark ? 'border-white/[0.06]' : 'border-zinc-950/[0.06]')}>
          <span
            className={cn(
              'hidden h-11 w-11 shrink-0 items-center justify-center rounded-2xl border sm:flex',
              isDark ? 'border-violet-500/25 bg-violet-500/10 text-violet-300' : 'border-violet-500/20 bg-violet-500/[0.08] text-violet-600',
            )}
            aria-hidden
          >
            <Rocket className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={`${baseId}-title`} className={cn('text-base font-bold sm:text-lg', isDark ? 'text-white' : 'text-zinc-950')}>
              Make your first call in under 5 minutes
            </h2>
            <p className={cn('mt-1 text-xs sm:text-sm', muted)}>
              {completedCount} of {totalSteps} complete · about {minutesLeft} min left
            </p>
            <div
              role="progressbar"
              aria-label="Setup progress"
              aria-valuemin={0}
              aria-valuemax={totalSteps}
              aria-valuenow={completedCount}
              className={cn('mt-3 h-1.5 max-w-md overflow-hidden rounded-full', isDark ? 'bg-white/[0.06]' : 'bg-zinc-950/[0.07]')}
            >
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-violet-500 to-cyan-400"
                initial={reduce ? false : { width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={dismissActivationChecklist}
            className={cn(
              'shrink-0 rounded-lg p-1.5 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60',
              isDark ? 'text-slate-500 hover:bg-white/[0.05] hover:text-slate-300' : 'text-zinc-400 hover:bg-zinc-950/[0.05] hover:text-zinc-600',
            )}
            aria-label="Hide setup checklist"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Steps — the active one expanded, the rest collapsed */}
        <ol className="relative space-y-1 p-2 sm:p-3">
          {ACTIVATION_STEP_ORDER.map((id, index) => {
            const meta = STEP_META[id];
            const Icon = meta.icon;
            const done = steps[id];
            const isActive = id === activeStep;
            const panelId = `${baseId}-${id}-panel`;

            const badge = (
              <span
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border',
                  done
                    ? isDark ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-400' : 'border-emerald-600/25 bg-emerald-500/10 text-emerald-600'
                    : isActive
                      ? isDark ? 'border-violet-500/30 bg-violet-500/10 text-violet-300' : 'border-violet-500/25 bg-violet-500/[0.08] text-violet-600'
                      : isDark ? 'border-white/[0.08] bg-white/[0.02] text-slate-500' : 'border-zinc-950/[0.08] bg-zinc-950/[0.02] text-zinc-400',
                )}
                aria-hidden
              >
                {done ? <Check className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
              </span>
            );

            if (isActive) {
              return (
                <li
                  key={id}
                  className={cn(
                    'rounded-2xl px-3 py-4 sm:px-4',
                    isDark
                      ? 'bg-white/[0.055] shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] ring-1 ring-violet-500/20'
                      : 'bg-violet-500/[0.05] shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] ring-1 ring-violet-500/20',
                  )}
                  aria-current="step"
                >
                  <div className="flex items-start gap-3 sm:gap-4">
                    {badge}
                    <div id={panelId} className="min-w-0 flex-1 space-y-3">
                      <div>
                        <p className={cn('text-[11px] font-semibold uppercase tracking-[0.14em]', isDark ? 'text-violet-300/80' : 'text-violet-600')}>
                          Step {index + 1} · Up next
                        </p>
                        <h3 className={cn('mt-0.5 text-base font-semibold', isDark ? 'text-white' : 'text-zinc-950')}>
                          {meta.title}
                        </h3>
                        <p className={cn('mt-1 text-sm', muted)}>{meta.description}</p>
                      </div>
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={id}
                          initial={reduce ? false : { opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="space-y-2"
                        >
                          {renderActions(id)}
                        </motion.div>
                      </AnimatePresence>
                    </div>
                  </div>
                </li>
              );
            }

            if (done) {
              return (
                <li key={id} className="flex items-center gap-3 rounded-xl px-3 py-2 sm:gap-4 sm:px-4">
                  {badge}
                  <span className={cn('text-sm font-medium line-through', isDark ? 'text-slate-500' : 'text-zinc-400')}>
                    {meta.title}
                  </span>
                  <span className="sr-only">(completed)</span>
                </li>
              );
            }

            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => setOpenStep(id)}
                  aria-expanded={false}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition sm:gap-4 sm:px-4',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60',
                    isDark ? 'hover:bg-white/[0.04]' : 'hover:bg-zinc-950/[0.03]',
                  )}
                >
                  {badge}
                  <span className={cn('min-w-0 flex-1 text-sm font-medium', isDark ? 'text-slate-300' : 'text-zinc-700')}>
                    {meta.title}
                  </span>
                  <ChevronDown className={cn('h-4 w-4 shrink-0', isDark ? 'text-slate-500' : 'text-zinc-400')} aria-hidden />
                  <span className="sr-only">Show step {index + 1}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <MicCheckDialog open={micOpen} onOpenChange={setMicOpen} />
    </motion.section>
  );
}
