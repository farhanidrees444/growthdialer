'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronRight, Phone, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { NumberHealthBadge } from '@/components/numbers/number-health-badge';
import {
  averageComputedHealth,
  formatHealthPercent,
  formatReputationScore,
  isConfirmedIssue,
  type PresentationTier,
} from '@/lib/numbers/health';

interface NumberStats {
  total_calls: number;
  connected: number;
  connect_rate: number;
  last_used: string | null;
}

interface NumberItem {
  id: string;
  phone_number: string;
  label: string | null;
  is_default: boolean;
  spam_status: string | null;
  computed_health?: number | null;
  reputation_score?: number | null;
  presentation_label?: string;
  presentation_tier?: PresentationTier;
  health_label?: string;
  has_reputation_check?: boolean;
  stats?: NumberStats;
}

function fmtPhone(p: string): string {
  const d = p.replace(/\D/g, '');
  if (d.length === 11) return `(${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7)}`;
  return p;
}

export function NumberHealthCard() {
  const [numbers, setNumbers] = useState<NumberItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchNumbers = async () => {
    try {
      const res = await fetch('/api/numbers/list');
      const data = await res.json() as { numbers?: NumberItem[] };
      setNumbers(data.numbers ?? []);
    } catch {
      // silent — keep previous state
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchNumbers();
    const interval = setInterval(() => void fetchNumbers(), 30_000);
    return () => clearInterval(interval);
  }, []);

  const active = numbers;
  const verified = active.filter((n) => n.has_reputation_check);
  const avgHealth = averageComputedHealth(verified);
  const flagged = active.filter(isConfirmedIssue).length;
  const needsCheck = active.filter((n) => !n.has_reputation_check).length;
  const allClear = flagged === 0;

  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-[1.5rem] border border-gd-line bg-[linear-gradient(180deg,rgba(255,255,255,0.055),rgba(255,255,255,0.02))] shadow-gd-2 backdrop-blur-xl">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_0%,rgba(52,211,153,0.12),transparent_34%)]" aria-hidden />
      <div className="relative flex items-center justify-between px-5 py-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-gd-success" />
          <h3 className="text-sm font-semibold text-white">Caller IDs</h3>
        </div>
        <Link
          href="/numbers"
          className="flex items-center gap-1 text-xs text-gd-fg-subtle transition-colors hover:text-gd-fg-muted"
        >
          Manage <ChevronRight className="h-3 w-3" />
        </Link>
      </div>

      {loading ? (
        <div className="relative flex-1 space-y-2 px-5 pb-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl border border-gd-line bg-gd-hover" />
          ))}
        </div>
      ) : active.length === 0 ? (
        <div className="relative flex flex-1 flex-col items-center justify-center gap-3 px-5 py-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-gd-line bg-gd-accent-soft">
            <Phone className="h-5 w-5 text-gd-accent-text" />
          </div>
          <div>
            <p className="text-sm font-semibold text-gd-fg-muted">No caller IDs yet</p>
            <p className="mt-1 max-w-[15rem] text-xs leading-relaxed text-gd-fg-subtle">
              Claim a line to place calls, receive inbound, and monitor line health.
            </p>
          </div>
          <Link href="/numbers" className="text-xs font-semibold text-gd-accent-text transition-colors hover:text-gd-accent-text">
            Search numbers →
          </Link>
        </div>
      ) : (
        <>
          <div className="relative grid grid-cols-3 gap-2 px-5 pb-4">
            {[
              {
                label: 'Lines',
                value: String(active.length),
                color: 'text-white',
              },
              {
                label: 'Status',
                value: allClear ? 'Clear' : String(flagged),
                color: allClear ? 'text-gd-success' : 'text-gd-warn',
              },
              {
                label: 'Deliverability',
                value: verified.length === 0 ? '—' : formatHealthPercent(avgHealth),
                color: 'text-gd-info',
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-gd-line bg-gd-hover px-3 py-2.5 text-center"
              >
                <p className={`text-lg font-light tabular-nums leading-none ${stat.color}`}>{stat.value}</p>
                <p className="mt-1 text-[9px] uppercase tracking-wider text-gd-fg-subtle">{stat.label}</p>
              </div>
            ))}
          </div>

          {needsCheck > 0 && (
            <p className="relative px-5 pb-3 text-[11px] text-gd-fg-subtle">
              {needsCheck} line{needsCheck === 1 ? '' : 's'} ready to verify.
            </p>
          )}

          <div className="relative flex-1 space-y-1.5 overflow-y-auto px-5 pb-5">
            {active.slice(0, 6).map((num, i) => {
              const tier = (num.presentation_tier ?? 'ready') as PresentationTier;
              const label = num.presentation_label ?? num.health_label ?? 'Ready';
              const checked = Boolean(num.has_reputation_check);

              return (
                <motion.div
                  key={num.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05, duration: 0.2 }}
                  className="flex items-center gap-3 rounded-xl border border-gd-line bg-gd-hover px-3 py-2.5 transition-colors hover:border-gd-line-strong hover:bg-gd-line"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-sm text-gd-fg">
                        {fmtPhone(num.phone_number)}
                      </span>
                      <NumberHealthBadge label={label} tier={tier} />
                    </div>
                    {num.label && (
                      <p className="truncate text-[10px] text-gd-fg-subtle">{num.label}</p>
                    )}
                    <p className="mt-1 text-[10px] text-gd-fg-subtle">
                      Rep. {formatReputationScore(num.reputation_score ?? null, checked)}
                      {checked ? '/100' : ' · not verified'}
                    </p>
                  </div>

                  {num.is_default && (
                    <span className="shrink-0 text-[9px] font-bold text-gd-info">DEF</span>
                  )}
                </motion.div>
              );
            })}
          </div>

          {active.length > 6 && (
            <Link
              href="/numbers"
              className="relative block border-t border-gd-line px-5 py-3 text-center text-xs text-gd-fg-subtle transition-colors hover:text-gd-fg-muted"
            >
              View all {active.length} lines →
            </Link>
          )}
        </>
      )}
    </div>
  );
}
