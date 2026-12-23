'use client';

/**
 * Homepage enhancement sections (2026-09-23).
 * New content sections built strictly on the existing pm-* design system:
 * trust strip, problem→solution, why-GrowthDialer, live-vs-roadmap.
 * Everything not live yet is in ONE place on the homepage: the
 * live-vs-roadmap section (Dec 2026: the separate intent, AI voice and
 * omnichannel roadmap sections were merged into it).
 *
 * Rules: one H1 stays on the page (these use H2 via SectionHead);
 * roadmap items are never presented as live; no fake companies, people,
 * logos, or statistics; all loops are transform/opacity, pause off-screen,
 * and freeze under prefers-reduced-motion.
 */
import Link from 'next/link';
import { ArrowRight, Check, Mic } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FEATURES, HOME_LIVE_ITEMS, HOME_ROADMAP_ITEMS, STATUS_LABEL, type FeatureId } from '@/lib/marketing/feature-status';
import { Reveal } from '@/components/ui/reveal';
import { SectionHead } from './Sections';
import { Marquee, useCycle, useIsCoarsePointer } from './motion';

/* ══ 1 · Trust / platform capability strip ═══════════════ */
const CAPABILITIES = [
  'Power Dialing',
  'Parallel Dialing',
  'AI Call Intelligence',
  'Call Recording',
  'Live Coaching',
  'Number Health',
];

export function TrustStrip() {
  const coarse = useIsCoarsePointer();
  return (
    <section aria-label="Platform capabilities" className="pm-section-tight pm-divider bg-white">
      <div className="pm-container">
        <SectionHead
          eyebrow="Built for modern outbound"
          title="Everything your reps need to turn calls into pipeline."
          className="!mb-10 sm:!mb-12"
        />
        <Reveal delay={120}>
          <Marquee
            items={CAPABILITIES}
            duration={coarse ? 54 : 36}
            label="GrowthDialer platform capabilities"
          />
        </Reveal>
      </div>
    </section>
  );
}

/* ══ 2 · Problem → solution workflow ═════════════════════ */
const OLD_STEPS = [
  'Find the next number',
  'Dial manually',
  'Wait through voicemail',
  'Write notes',
  'Update CRM',
  'Schedule follow-up',
  'Repeat',
];
const NEW_STEPS = [
  'Queue ready',
  'Power or parallel dial',
  'Connect with humans',
  'Conversation captured',
  'AI creates call brief',
  'Outcome logged',
  'Next call',
];

function WorkflowPanel({
  label,
  steps,
  active,
  tone,
}: {
  label: string;
  steps: string[];
  active: number;
  tone: 'old' | 'new';
}) {
  const isNew = tone === 'new';
  return (
    <div
      className={cn(
        'h-full rounded-[1.4rem] border p-6 sm:p-8',
        isNew
          ? 'border-[#6d28d9]/25 bg-white shadow-[0_24px_64px_-32px_rgba(109,40,217,0.35)]'
          : 'border-zinc-950/[0.07] bg-zinc-50/70'
      )}
    >
      <p
        className={cn(
          'font-mono text-[11px] font-semibold uppercase tracking-[0.2em]',
          isNew ? 'text-[#6d28d9]' : 'text-zinc-400'
        )}
      >
        {label}
      </p>
      <ol className="mt-6 space-y-1">
        {steps.map((s, i) => {
          const isActive = i === active;
          return (
            <li
              key={s}
              className={cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14.5px] transition-all duration-500',
                isActive
                  ? isNew
                    ? 'bg-[#6d28d9]/[0.07] font-semibold text-zinc-950'
                    : 'bg-zinc-950/[0.05] font-semibold text-zinc-900'
                  : 'text-zinc-400'
              )}
            >
              <span
                className={cn(
                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold transition-all duration-500',
                  isActive
                    ? isNew
                      ? 'bg-[#6d28d9] text-white'
                      : 'bg-zinc-900 text-white'
                    : 'bg-zinc-950/[0.06] text-zinc-400'
                )}
                aria-hidden
              >
                {i + 1}
              </span>
              {s}
              {isActive && isNew && (
                <span className="pm-pulse-dot ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-[#6d28d9]" aria-hidden />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function ProblemSolution() {
  const { step, ref, reduced } = useCycle(OLD_STEPS.length, 1400);
  const active = reduced ? -1 : step;
  return (
    <section className="pm-section pm-divider bg-white">
      <div ref={ref} className="pm-container">
        <SectionHead
          eyebrow="Why GrowthDialer"
          title={
            <>
              Your reps were hired to sell.
              <br className="hidden sm:block" /> Not dial numbers and write notes.
            </>
          }
          lede="GrowthDialer removes the repetitive work around every conversation so your team can spend more time talking to prospects."
        />
        <div className="grid gap-4 lg:grid-cols-2">
          <Reveal className="h-full">
            <WorkflowPanel label="Traditional workflow" steps={OLD_STEPS} active={active} tone="old" />
          </Reveal>
          <Reveal delay={120} className="h-full">
            <WorkflowPanel label="With GrowthDialer" steps={NEW_STEPS} active={active} tone="new" />
          </Reveal>
        </div>
        {!reduced && (
          <div
            className="mx-auto mt-8 h-1 max-w-md overflow-hidden rounded-full bg-zinc-950/[0.07]"
            role="progressbar"
            aria-label="Workflow comparison cycle"
            aria-valuemin={1}
            aria-valuemax={OLD_STEPS.length}
            aria-valuenow={step + 1}
          >
            <div
              className="h-full rounded-full bg-[#6d28d9] transition-all duration-500 ease-linear"
              style={{ width: `${((step + 1) / OLD_STEPS.length) * 100}%` }}
            />
          </div>
        )}
      </div>
    </section>
  );
}

/* ══ 6 · Why GrowthDialer — before / during / after ═══════ */
const PILLARS = [
  {
    stage: 'Before the call',
    title: 'Walk in prepared',
    body: 'Know who you’re calling and what happened last time — the lead’s history and an AI brief are on screen before you dial.',
    chip: 'Context loaded',
  },
  {
    stage: 'During the call',
    title: 'Stay in the conversation',
    body: 'Keep your eyes on the prospect, not the software — the next number is queued and the call is recorded while you talk.',
    chip: 'Recording on'
  },
  {
    stage: 'After the call',
    title: 'Skip the after-call admin',
    body: 'The transcript and outcome land on the lead on every plan; Growth and Pro add an AI summary with next steps.',
    chip: 'AI brief ready',
  },
];

export function WhyGrowthDialer() {
  /* 3 phases × 2.4s ≈ 7s loop */
  const { step: phase, ref, reduced } = useCycle(PILLARS.length, 2400);
  const p = reduced ? 2 : phase;

  return (
    <section className="pm-section pm-divider bg-zinc-50/60">
      <div ref={ref} className="pm-container">
        <SectionHead
          eyebrow="Built differently"
          title="Calling isn't a checkbox. It's the workflow."
          lede="GrowthDialer is built around the conversation itself — before the call, while you're talking, and after you hang up."
        />
        <div className="grid items-stretch gap-4 lg:grid-cols-[1fr_1.1fr]">
          <div className="grid gap-4">
            {PILLARS.map((pl, i) => {
              const isActive = i === p;
              const isPast = i < p;
              return (
                <Reveal key={pl.stage} delay={i * 80} className="h-full">
                  <article
                    className={cn(
                      'h-full rounded-[1.4rem] border p-6 transition-all duration-500 sm:p-7',
                      isActive
                        ? 'border-[#6d28d9]/30 bg-white shadow-[0_24px_56px_-28px_rgba(109,40,217,0.45)]'
                        : 'border-zinc-950/[0.07] bg-white/60'
                    )}
                  >
                    <p
                      className={cn(
                        'font-mono text-[11px] font-semibold uppercase tracking-[0.2em] transition-colors duration-500',
                        isActive ? 'text-[#6d28d9]' : 'text-zinc-400'
                      )}
                    >
                      {pl.stage}
                    </p>
                    <h3 className="pm-h-card mt-3">{pl.title}</h3>
                    <p className="pm-body mt-2 !text-[14px]">{pl.body}</p>
                  </article>
                </Reveal>
              );
            })}
          </div>

          {/* the accumulating prospect record */}
          <Reveal delay={140} className="h-full">
            <div className="flex h-full flex-col overflow-hidden rounded-[1.4rem] border border-zinc-950/[0.08] bg-white shadow-[0_32px_64px_-32px_rgba(9,9,11,0.25)]">
              <div className="flex items-center justify-between border-b border-zinc-950/[0.06] px-5 py-4 sm:px-6">
                <p className="text-[13px] font-semibold text-zinc-900">Prospect record</p>
                <span className="pm-chip !gap-1.5 !text-[11px]">
                  <span className="pm-pulse-dot h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
                  Live
                </span>
              </div>
              <div className="flex flex-1 flex-col justify-center gap-3 p-5 sm:p-6">
                {PILLARS.map((pl, i) => {
                  const shown = reduced ? true : i <= p;
                  return (
                    <div
                      key={pl.chip}
                      className={cn(
                        'flex items-center gap-3 rounded-xl border px-4 py-3.5 transition-all duration-500',
                        shown
                          ? 'translate-y-0 border-[#6d28d9]/25 bg-[#6d28d9]/[0.05] opacity-100'
                          : 'translate-y-2 border-zinc-950/[0.05] bg-zinc-50/50 opacity-40'
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors duration-500',
                          shown ? 'bg-[#6d28d9] text-white' : 'bg-zinc-950/[0.06] text-zinc-400'
                        )}
                      >
                        <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
                      </span>
                      <div>
                        <p className="text-[13.5px] font-semibold text-zinc-900">{pl.chip}</p>
                        <p className="text-[12px] text-zinc-500">{pl.stage}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="border-t border-zinc-950/[0.06] px-5 py-3.5 text-[12.5px] text-zinc-500 sm:px-6">
                Every call enriches the record — nothing is typed twice.
              </p>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

/* ══ 7 · Live today vs roadmap ═══════════════════════════ */
/* Both lists come from lib/marketing/feature-status.ts — one status per feature. */
const LIVE_ITEMS = HOME_LIVE_ITEMS;
/* One plain line per roadmap item: what it would do, never "live". */
const ROADMAP_NOTES: Partial<Record<FeatureId, string>> = {
  aiVoiceAgents: 'AI that handles repetitive qualifying calls and hands real buyers to a rep.',
  aiReceptionist: 'Answers incoming calls when nobody can pick up, takes a message and books a call back.',
  buyerIntent: 'Signals from your calls that show who is ready to buy, so the right lead is called first.',
  multichannel: 'Calls, texts and follow-ups for one prospect in one history.',
  workflowAutomation: 'Rules that trigger the next step after each call outcome.',
  publicApi: 'An API and webhooks to connect GrowthDialer to your own tools.',
};
const NOTE_BY_NAME = new Map<string, string>(
  (Object.keys(ROADMAP_NOTES) as FeatureId[]).map((id) => [FEATURES[id].name, ROADMAP_NOTES[id] ?? '']),
);
const ROADMAP_ITEMS = HOME_ROADMAP_ITEMS.map((name) => ({
  name,
  note: NOTE_BY_NAME.get(name) ?? '',
  status: STATUS_LABEL.roadmap,
}));

export function LiveRoadmap() {
  return (
    <section className="pm-section pm-divider bg-white">
      <div className="pm-container">
        <SectionHead
          eyebrow="Product direction"
          title="Useful today. Building toward the complete AI sales communication layer."
          lede={
            <>
              Transparent about what you can use now — and what comes next.{' '}
              <Link href="/features" className="font-semibold text-[#6d28d9] underline-offset-4 hover:underline">
                Tour the live platform
              </Link>
              {' '}or{' '}
              <Link href="/roadmap" className="font-semibold text-[#6d28d9] underline-offset-4 hover:underline">
                follow the roadmap
              </Link>
              .
            </>
          }
        />
        <div className="mx-auto grid max-w-5xl gap-4 md:grid-cols-2">
          {/* live */}
          <Reveal className="h-full">
            <article className="h-full rounded-[1.4rem] border border-emerald-600/20 bg-emerald-500/[0.03] p-6 sm:p-8">
              <p className="flex items-center gap-2.5 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-700">
                <span className="pm-pulse-dot h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
                Live today
              </p>
              <ul className="mt-6 space-y-1">
                {LIVE_ITEMS.map((item, i) => (
                  <Reveal key={item} delay={i * 40}>
                    <li className="flex items-center gap-3 rounded-lg px-2 py-2 text-[14.5px] font-medium text-zinc-800">
                      <Check className="h-4 w-4 shrink-0 text-emerald-600" strokeWidth={3} aria-hidden />
                      {item}
                    </li>
                  </Reveal>
                ))}
              </ul>
            </article>
          </Reveal>
          {/* roadmap */}
          <Reveal delay={120} className="h-full">
            <article className="h-full rounded-[1.4rem] border border-dashed border-zinc-950/[0.15] bg-zinc-50/60 p-6 sm:p-8">
              <p className="flex items-center gap-2.5 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-500">
                <span className="h-2 w-2 rounded-full bg-zinc-300" aria-hidden />
                Roadmap
              </p>
              <ul className="mt-6 space-y-1">
                {ROADMAP_ITEMS.map((item, i) => (
                  <Reveal key={item.name} delay={i * 40}>
                    <li className="flex items-start justify-between gap-3 rounded-lg px-2 py-2 text-[14.5px] font-medium text-zinc-600">
                      <span className="flex items-start gap-3">
                        <Mic className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" aria-hidden />
                        <span>
                          {item.name}
                          {item.note && (
                            <span className="mt-0.5 block text-[13px] font-normal leading-snug text-zinc-500">{item.note}</span>
                          )}
                        </span>
                      </span>
                      <span
                        className={cn(
                          'mt-0.5 shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.08em]',
                          'bg-zinc-950/[0.05] text-zinc-500'
                        )}
                      >
                        {item.status}
                      </span>
                    </li>
                  </Reveal>
                ))}
              </ul>
              <Link
                href="/roadmap"
                className="mt-6 inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#6d28d9] underline-offset-4 hover:underline"
              >
                See what we’re building next <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </article>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
