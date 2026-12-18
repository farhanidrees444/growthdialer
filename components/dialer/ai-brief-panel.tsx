'use client';

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Sparkles, RefreshCw, Clock, Lock, Brain, MessageCircle, Orbit } from 'lucide-react';
import type { LeadRecord } from '@/lib/dialer/dialer-types';

interface AiBrief {
  bestTime: { text: string; confidence: number; basis: string };
  talkingPoints: string[];
  memories: { date: string; snippet: string }[];
  generatedAt: string;
}

interface AiBriefPanelProps {
  lead: LeadRecord;
}

function ConfidenceDots({ value, max = 5 }: { value: number; max?: number }) {
  return (
    <div className="flex gap-1">
      {Array.from({ length: max }, (_, i) => (
        <motion.div
          key={i}
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: i * 0.045, type: 'spring', stiffness: 200, damping: 25 }}
          className={`h-1.5 w-6 rounded-full ${i < value ? 'bg-gd-info-soft shadow-gd-2' : 'bg-gd-line-strong'}`}
        />
      ))}
    </div>
  );
}

function Skeleton({ className }: { className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded bg-white/[0.04] ${className}`}>
      <motion.div
        aria-hidden
        className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/[0.055] to-transparent"
        initial={{ x: '-120%' }}
        animate={{ x: '240%' }}
        transition={{ duration: 1.7, repeat: Infinity, ease: 'linear' }}
      />
    </div>
  );
}

export function AiBriefPanel({ lead }: AiBriefPanelProps) {
  const [brief, setBrief] = useState<AiBrief | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/dialer/lead-context/${lead.id}`);
      if (res.ok) {
        const data = await res.json() as { brief: AiBrief };
        setBrief(data.brief);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [lead.id]);

  useEffect(() => { load(); }, [load]);

  const ago = brief
    ? (() => {
        const diff = Date.now() - new Date(brief.generatedAt).getTime();
        const s = Math.floor(diff / 1000);
        return s < 60 ? `${s}s ago` : `${Math.floor(s / 60)}m ago`;
      })()
    : null;

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-gd-hover backdrop-blur-xl">
      <motion.div
        aria-hidden
        className="pointer-events-none absolute right-0 top-0 h-32 w-32 rounded-bl-full bg-[radial-gradient(circle_at_100%_0%,rgba(139,92,246,0.28),rgba(6,182,212,0.10)_42%,transparent_70%)]"
        animate={{ opacity: [0.45, 0.9, 0.45] }}
        transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
      />
      <div aria-hidden className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-cyan-300/50 to-violet-300/50" />
      {/* Header */}
      <div className="relative flex items-center justify-between border-b border-gd-line px-4 py-3">
        <div className="flex items-center gap-2">
          <motion.span
            className="flex h-7 w-7 items-center justify-center rounded-xl border border-gd-accent-line bg-gd-accent-soft text-gd-accent-text"
            animate={{ boxShadow: ['0 0 0 rgba(139,92,246,0)', '0 0 24px rgba(139,92,246,0.22)', '0 0 0 rgba(139,92,246,0)'] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          >
            <Sparkles className="w-3.5 h-3.5" />
          </motion.span>
          <span className="text-sm font-semibold tracking-[-0.01em] text-white">AI Brief</span>
          {ago && (
            <motion.span
              key={brief?.generatedAt}
              initial={{ opacity: 0, y: -3 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-full border border-gd-line bg-gd-hover px-2 py-0.5 text-[10px] text-gd-fg-subtle"
            >
              Generated {ago}
            </motion.span>
          )}
        </div>
        <motion.button
          onClick={load}
          disabled={loading}
          whileTap={{ scale: 0.92 }}
          className="rounded-lg p-1.5 text-gd-fg-subtle transition-all duration-200 hover:bg-gd-line hover:text-gd-info disabled:opacity-30 focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70"
          aria-label="Regenerate AI brief"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-gd-info' : ''}`} />
        </motion.button>
      </div>

      <div className="relative flex-1 overflow-y-auto px-4 py-4 space-y-5 scrollbar-hide">
        {/* Best Time to Call */}
        <section className="rounded-2xl border border-gd-line bg-gd-hover p-3 backdrop-blur-xl">
          <div className="text-[11px] uppercase tracking-widest text-gd-fg-subtle mb-2">Best Time to Call</div>
          {loading ? (
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          ) : brief ? (
            <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 25 }} className="space-y-2">
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-gd-info flex-shrink-0" />
                <span className="text-sm text-white">{brief.bestTime.text}</span>
              </div>
              <ConfidenceDots value={brief.bestTime.confidence} />
              <p className="text-xs text-gd-fg-subtle">{brief.bestTime.basis}</p>
            </motion.div>
          ) : (
            <p className="text-xs text-gd-fg-subtle">Unable to generate</p>
          )}
        </section>

        {/* Talking Points */}
        <section className="rounded-2xl border border-gd-line bg-gd-hover p-3 backdrop-blur-xl">
          <div className="text-[11px] uppercase tracking-widest text-gd-fg-subtle mb-2">Talking Points</div>
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => <Skeleton key={i} className="h-4 w-full" />)}
            </div>
          ) : brief?.talkingPoints && brief.talkingPoints.length > 0 ? (
            <motion.ul initial="hidden" animate="show" className="space-y-2">
              {brief.talkingPoints.map((point, i) => (
                <motion.li
                  key={i}
                  variants={{
                    hidden: { opacity: 0, y: 8 },
                    show: { opacity: 1, y: 0, transition: { delay: i * 0.07, type: 'spring', stiffness: 200, damping: 25 } },
                  }}
                  className="flex items-start gap-2 rounded-xl border border-gd-line bg-gd-hover px-2.5 py-2 text-sm text-gd-fg-muted"
                >
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-gd-info/30 bg-gd-info-soft text-gd-info">
                    <MessageCircle className="h-3 w-3" />
                  </span>
                  <span>{point}</span>
                </motion.li>
              ))}
            </motion.ul>
          ) : (
            <p className="text-xs text-gd-fg-subtle">No talking points available</p>
          )}
        </section>

        {/* What AI Remembers */}
        <section className="rounded-2xl border border-gd-line bg-gd-hover p-3 backdrop-blur-xl">
          <div className="text-[11px] uppercase tracking-widest text-gd-fg-subtle mb-2">What AI Remembers</div>
          {loading ? (
            <Skeleton className="h-12 w-full" />
          ) : brief?.memories && brief.memories.length > 0 ? (
            <div className="space-y-2">
              {brief.memories.map((m, i) => (
                <div key={i} className="rounded-xl border border-gd-line bg-gd-hover p-2.5 text-xs text-gd-fg-muted">
                  <div className="text-gd-fg-subtle text-[10px] mb-0.5">{m.date}</div>
                  {m.snippet}
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-gd-line bg-gd-hover p-4 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-gd-accent-line bg-gd-accent-soft text-gd-accent-text">
                <Brain className="h-5 w-5" />
              </div>
              <p className="text-xs font-medium text-gd-fg-muted">No memory yet</p>
              <p className="mt-1 text-xs text-gd-fg-subtle">AI learns preferences and objections from each conversation.</p>
            </div>
          )}
        </section>

        {/* Live AI Coach — locked */}
        <section className="relative overflow-hidden rounded-2xl border border-gd-line bg-gd-hover p-3 backdrop-blur-xl">
          <div className="text-[11px] uppercase tracking-widest text-gd-fg-subtle mb-2">Live AI Coach</div>
          <div className="pointer-events-none opacity-45">
            <div className="p-3 rounded-xl bg-gd-hover border border-gd-line space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-gd-fg-muted">Sentiment</span>
                <div className="flex gap-1">
                  {[1,2,3,4,5].map(i => <div key={i} className="w-4 h-1.5 rounded-full bg-gd-line-strong" />)}
                </div>
              </div>
              <div className="h-3 rounded bg-gd-line-strong w-2/3" />
              <div className="h-3 rounded bg-gd-line-strong w-1/2" />
            </div>
          </div>
          <div className="absolute inset-0 flex items-center justify-center bg-gd-canvas backdrop-blur-[3px]">
            <div className="flex items-center gap-2 rounded-full border border-gd-line-strong bg-gd-hover px-3 py-1.5 shadow-gd-2 backdrop-blur-xl">
              <span className="flex h-6 w-6 items-center justify-center rounded-full border border-gd-info/30 bg-gd-info-soft text-gd-info">
                <Lock className="w-3 h-3" />
              </span>
              <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-gd-fg-muted">Activates in v2</span>
            </div>
          </div>
        </section>

        <div className="rounded-2xl border border-gd-line bg-gd-hover p-3 text-xs text-gd-fg-subtle">
          <div className="flex items-center gap-2">
            <Orbit className="h-3.5 w-3.5 text-gd-info" />
            <span>Brief updates are tuned for live outbound prep.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
