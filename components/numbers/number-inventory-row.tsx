'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  ChevronDown,
  Copy,
  Edit2,
  Loader2,
  MoreHorizontal,
  Shield,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { NumberHealthBadge } from '@/components/numbers/number-health-badge';
import { NumberBillingBadge } from '@/components/numbers/number-billing-badge';
import { NumberStatusIndicator } from '@/components/numbers/number-health-ring';
import {
  formatHealthPercent,
  formatReputationScore,
  PRESENTATION_STYLES,
  type PresentationTier,
} from '@/lib/numbers/health';
import type { PurchasedNumberRecord } from '@/lib/numbers/inventory';
import { cn } from '@/lib/utils';

function fmtPhone(phone: string): string {
  const m = phone.match(/^\+1(\d{3})(\d{3})(\d{4})$/);
  if (m) return `+1 (${m[1]}) ${m[2]}-${m[3]}`;
  return phone;
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function spamLabel(status: string | null, checked: boolean): string | null {
  if (!checked) return null;
  const s = status ?? 'clean';
  if (s === 'clean') return 'Verified clean';
  if (s === 'low_risk') return 'Low risk';
  if (s === 'flagged') return 'Flagged';
  return 'Blocked';
}

export function NumberInventoryRow({
  num,
  retailPrice,
  isOnlyNumber,
  onSetDefault,
  onRelease,
  onSpamCheck,
  onLabelSave,
  onSettingsPatch,
  onExtend,
}: {
  num: PurchasedNumberRecord;
  retailPrice: number;
  isOnlyNumber: boolean;
  onSetDefault: () => Promise<void>;
  onRelease: () => Promise<void>;
  onSpamCheck: () => Promise<void>;
  onLabelSave: (label: string) => Promise<void>;
  onSettingsPatch: (patch: Record<string, unknown>) => Promise<void>;
  onExtend: () => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmRelease, setConfirmRelease] = useState(false);
  const [busy, setBusy] = useState<'default' | 'spam' | 'release' | null>(null);
  const [copied, setCopied] = useState(false);
  const [editingLabel, setEditingLabel] = useState(false);
  const [labelVal, setLabelVal] = useState(num.label ?? '');

  const stats = num.stats ?? { total_calls: 0, connected: 0, connect_rate: 0, last_used: null };
  const tier = (num.presentation_tier ?? 'ready') as PresentationTier;
  const label = num.presentation_label ?? num.health_label ?? 'Ready';
  const styles = PRESENTATION_STYLES[tier];
  const checked = Boolean(num.has_reputation_check);
  const verifyLabel = spamLabel(num.spam_status, checked);

  async function run(action: 'default' | 'spam' | 'release', fn: () => Promise<void>) {
    setBusy(action);
    try {
      await fn();
    } finally {
      setBusy(null);
      setMenuOpen(false);
    }
  }

  return (
    <div
      className={cn(
        'group overflow-hidden rounded-2xl border transition-all duration-200',
        num.is_expired
          ? 'border-gd-danger/30 bg-gd-danger-soft opacity-90'
          : num.needs_attention
          ? 'border-orange-500/25 bg-orange-500/[0.03] shadow-[0_0_0_1px_rgba(251,146,60,0.08)]'
          : 'border-gd-line bg-gd-hover hover:border-gd-line-strong hover:bg-gd-line',
        num.is_default && !num.is_expired && 'ring-1 ring-cyan-500/15',
      )}
    >
      <div className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:gap-6 lg:p-5">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          <NumberStatusIndicator tier={tier} size={44} />

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(num.phone_number);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="font-mono text-lg font-semibold tracking-tight text-white transition hover:text-gd-info"
              >
                {fmtPhone(num.phone_number)}
              </button>
              {num.is_default && (
                <span className="inline-flex items-center gap-1 rounded-md border border-gd-info/30 bg-gd-info-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-gd-info">
                  <Star className="h-2.5 w-2.5 fill-cyan-400" />
                  Default
                </span>
              )}
              <NumberHealthBadge label={label} tier={tier} />
              {copied && <span className="text-[10px] font-medium text-gd-success">Copied</span>}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gd-fg-subtle">
              {editingLabel ? (
                <span className="flex items-center gap-1.5">
                  <input
                    autoFocus
                    value={labelVal}
                    onChange={(e) => setLabelVal(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void onLabelSave(labelVal).then(() => setEditingLabel(false));
                      if (e.key === 'Escape') setEditingLabel(false);
                    }}
                    className="dash-input h-8 w-40 px-2.5 text-xs!"
                    placeholder="e.g. Sales line"
                  />
                  <button type="button" onClick={() => void onLabelSave(labelVal).then(() => setEditingLabel(false))} className="text-gd-success">
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => setEditingLabel(false)} className="text-gd-fg-subtle">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingLabel(true)}
                  className="inline-flex items-center gap-1 text-gd-fg-subtle transition hover:text-gd-fg-muted"
                >
                  {num.label ? <span className="text-gd-fg-muted">{num.label}</span> : <span>Add label</span>}
                  <Edit2 className="h-3 w-3 opacity-60" />
                </button>
              )}
              <span className="hidden text-gd-fg-subtle sm:inline">·</span>
              <span>${retailPrice.toFixed(2)}/mo</span>
              <span className="text-gd-fg-subtle">·</span>
              <span className={num.billing_status === 'active' ? 'text-gd-success' : 'text-gd-warn'}>
                {num.billing_status === 'active' ? 'Active' : 'Billing pending'}
              </span>
            </div>

            <NumberBillingBadge num={num} onExtend={onExtend} />

            {num.is_expired && (
              <p className="text-xs text-gd-danger">
                This line has expired — extend it or outbound calls will be blocked.
              </p>
            )}

            <div className="flex flex-wrap gap-2 pt-0.5">
              <MetricPill
                label="30d calls"
                value={stats.total_calls === 0 ? '—' : String(stats.total_calls)}
              />
              {typeof stats.daily_cap === 'number' && (
                <MetricPill
                  label="Today"
                  value={String(stats.calls_today ?? 0)}
                  sub={`/${stats.daily_cap}`}
                  warn={(stats.calls_today ?? 0) >= stats.daily_cap}
                />
              )}
              <MetricPill
                label="Connect"
                value={stats.total_calls === 0 ? '—' : `${stats.connect_rate}%`}
                highlight={stats.connect_rate >= 20}
              />
              <MetricPill
                label="Reputation"
                value={formatReputationScore(num.reputation_score ?? null, checked)}
                sub={checked ? '/100' : undefined}
              />
              {verifyLabel && (
                <span className={cn(
                  'inline-flex items-center rounded-md border px-2 py-1 text-[10px] font-medium',
                  num.spam_status === 'clean' || num.spam_status === 'low_risk'
                    ? 'border-gd-success/30 bg-gd-success-soft text-gd-success'
                    : 'border-orange-500/25 bg-orange-500/10 text-orange-300',
                )}>
                  {verifyLabel}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 lg:shrink-0">
          {!num.is_expired && !checked && (
            <button
              type="button"
              disabled={busy === 'spam'}
              onClick={() => void run('spam', onSpamCheck)}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600/90 to-violet-500/80 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-violet-900/20 transition hover:from-violet-600 hover:to-violet-500 disabled:opacity-50 lg:flex-none"
            >
              {busy === 'spam' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Shield className="h-3.5 w-3.5" />}
              Verify line
            </button>
          )}
          {!num.is_expired && checked && (
            <button
              type="button"
              disabled={busy === 'spam'}
              onClick={() => void run('spam', onSpamCheck)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gd-line-strong bg-gd-hover px-3 py-2.5 text-xs font-medium text-gd-fg-muted transition hover:border-gd-line-strong hover:text-white disabled:opacity-50"
            >
              {busy === 'spam' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Shield className="h-3.5 w-3.5" />}
              Recheck
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-gd-line-strong text-gd-fg-subtle transition hover:border-gd-line-strong hover:text-white"
            aria-label="Toggle details"
          >
            <ChevronDown className={cn('h-4 w-4 transition-transform duration-200', expanded && 'rotate-180')} />
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-gd-line-strong text-gd-fg-subtle transition hover:border-gd-line-strong hover:text-white"
              aria-label="More actions"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} aria-hidden />
                <div className={cn(
                  'absolute right-0 top-full z-50 mt-1.5 w-44 rounded-xl border p-1 shadow-2xl backdrop-blur-xl',
                  'border-gd-line-strong bg-gd-canvas',
                )}>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(num.phone_number);
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-gd-fg-muted hover:bg-gd-line"
                  >
                    <Copy className="h-3.5 w-3.5" /> Copy number
                  </button>
                  {!num.is_default && (
                    <button
                      type="button"
                      onClick={() => void run('default', onSetDefault)}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-gd-fg-muted hover:bg-gd-line"
                    >
                      <Star className="h-3.5 w-3.5" /> Set as default
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmRelease(true);
                      setMenuOpen(false);
                      setExpanded(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-gd-danger hover:bg-gd-danger-soft"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Release number
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className={cn(
              'overflow-hidden border-t',
              'border-gd-line bg-gd-sunken',
            )}
          >
            <div className="space-y-4 px-5 py-4">
              <p className="text-sm leading-relaxed text-gd-fg-muted">{num.health_insight}</p>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <DetailStat label="Health score" value={formatHealthPercent(num.computed_health ?? null)} />
                <DetailStat label="Last used" value={stats.last_used ? fmtDate(stats.last_used) : 'Never'} />
                <DetailStat label="Connected" value={stats.total_calls === 0 ? '—' : String(stats.connected)} />
                <DetailStat
                  label="Line status"
                  value={label}
                  valueClass={styles.text}
                />
              </div>

              <div className="dash-card space-y-3 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-gd-fg-subtle">Line settings</p>
                <label className="flex items-center justify-between gap-3 text-sm text-gd-fg-muted">
                  <span>Enable recording</span>
                  <input
                    type="checkbox"
                    checked={num.settings?.recording_enabled !== false}
                    onChange={(e) => void onSettingsPatch({ recording_enabled: e.target.checked })}
                    className="h-4 w-4 rounded border-gd-line-strong bg-transparent accent-cyan-400"
                  />
                </label>
                <label className="flex flex-col gap-1.5 text-sm text-gd-fg-muted">
                  <span>Inbound routing override</span>
                  <select
                    value={num.settings?.inbound_mode ?? ''}
                    onChange={(e) => void onSettingsPatch({
                      inbound_mode: e.target.value || null,
                    })}
                    className="dash-input px-3 py-2 text-xs!"
                  >
                    <option value="">Use account default</option>
                    <option value="browser">Ring in browser</option>
                    <option value="forward">Forward to phone</option>
                    <option value="voicemail">Voicemail only</option>
                    <option value="off">Reject calls</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1.5 text-sm text-gd-fg-muted">
                  <span>Caller ID name (CNAM)</span>
                  <input
                    type="text"
                    maxLength={15}
                    placeholder="Workspace default"
                    defaultValue={num.settings?.cnam_presentation ?? ''}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v !== (num.settings?.cnam_presentation ?? '')) {
                        void onSettingsPatch({ cnam_presentation: v || null });
                      }
                    }}
                    className="dash-input px-3 py-2 text-xs!"
                  />
                </label>
              </div>

              {confirmRelease && (
                <div className="flex flex-col gap-3 rounded-xl border border-gd-danger/30 bg-gd-danger-soft p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-gd-danger">Release this number?</p>
                    <p className="mt-0.5 text-xs text-gd-fg-subtle">
                      {isOnlyNumber ? "You'll have no caller IDs left." : 'This cannot be undone.'}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setConfirmRelease(false)} className="rounded-lg border border-gd-line-strong px-3 py-2 text-xs text-gd-fg-muted hover:text-white">
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={busy === 'release'}
                      onClick={() => void run('release', onRelease)}
                      className="rounded-lg border border-gd-danger/30 bg-gd-danger-soft px-3 py-2 text-xs font-semibold text-gd-danger"
                    >
                      {busy === 'release' ? 'Releasing…' : 'Release'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MetricPill({
  label,
  value,
  sub,
  highlight,
  warn,
}: {
  label: string;
  value: string;
  sub?: string;
  highlight?: boolean;
  warn?: boolean;
}) {
  return (
    <div className={cn(
      'rounded-lg border px-2.5 py-1.5',
      'border-gd-line bg-gd-sunken',
    )}>
      <p className="text-[9px] font-semibold uppercase tracking-wider text-gd-fg-subtle">{label}</p>
      <p className={cn('mt-0.5 text-xs font-semibold tabular-nums', warn ? 'text-gd-warn' : highlight ? 'text-gd-success' : 'text-gd-fg-muted')}>
        {value}
        {sub && <span className="text-[10px] font-normal text-gd-fg-subtle">{sub}</span>}
      </p>
    </div>
  );
}

function DetailStat({
  label,
  value,
  valueClass,
}: {
  label: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <div className="rounded-xl border border-gd-line bg-gd-hover px-3 py-2.5">
      <p className="text-[9px] font-bold uppercase tracking-wider text-gd-fg-subtle">{label}</p>
      <p className={cn('mt-1 text-sm font-semibold text-white', valueClass)}>{value}</p>
    </div>
  );
}
