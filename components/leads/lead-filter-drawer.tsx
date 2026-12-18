'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Filter, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface LeadFilters {
  statuses: string[];
  sources: string[];
  lastContact: string;
  hasPhone: boolean | null;
  hasEmail: boolean | null;
  hasNotes: boolean | null;
  minAttempts: number;
  maxAttempts: number;
}

export const EMPTY_FILTERS: LeadFilters = {
  statuses: [],
  sources: [],
  lastContact: '',
  hasPhone: null,
  hasEmail: null,
  hasNotes: null,
  minAttempts: 0,
  maxAttempts: 999,
};

export function isFilterActive(f: LeadFilters): boolean {
  return (
    f.statuses.length > 0 ||
    f.sources.length > 0 ||
    !!f.lastContact ||
    f.hasPhone !== null ||
    f.hasEmail !== null ||
    f.hasNotes !== null ||
    f.minAttempts > 0 ||
    f.maxAttempts < 999
  );
}

const ALL_STATUSES = [
  { value: 'new', label: 'New' },
  { value: 'queued', label: 'Queued' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'connected', label: 'Connected' },
  { value: 'callback', label: 'Callback' },
  { value: 'meeting_booked', label: 'Meeting Booked' },
  { value: 'not_interested', label: 'Not Interested' },
  { value: 'do_not_call', label: 'DNC' },
];

const ALL_SOURCES = [
  { value: 'manual', label: 'Manual' },
  { value: 'import', label: 'CSV Import' },
  { value: 'api', label: 'API' },
];

const LAST_CONTACT_OPTIONS = [
  { value: '', label: 'Any time' },
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'never', label: 'Never contacted' },
];

interface Props {
  open: boolean;
  filters: LeadFilters;
  onChange: (f: LeadFilters) => void;
  onClose: () => void;
}

export function LeadFilterDrawer({ open, filters, onChange, onClose }: Props) {
  const [draft, setDraft] = useState<LeadFilters>(filters);

  const toggleStatus = (v: string) => {
    setDraft((p) => ({
      ...p,
      statuses: p.statuses.includes(v)
        ? p.statuses.filter((s) => s !== v)
        : [...p.statuses, v],
    }));
  };

  const toggleSource = (v: string) => {
    setDraft((p) => ({
      ...p,
      sources: p.sources.includes(v)
        ? p.sources.filter((s) => s !== v)
        : [...p.sources, v],
    }));
  };

  const apply = () => {
    onChange(draft);
    onClose();
  };

  const reset = () => {
    const fresh = { ...EMPTY_FILTERS };
    setDraft(fresh);
    onChange(fresh);
    onClose();
  };

  const hasChanges = JSON.stringify(draft) !== JSON.stringify(filters);
  const filterActive = isFilterActive(draft);

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-40 bg-gd-sunken backdrop-blur-sm lg:hidden"
            onClick={onClose}
          />

          {/* Drawer */}
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 26, stiffness: 280 }}
            className={cn(
              'fixed right-0 top-0 bottom-0 z-50 flex w-full max-w-sm flex-col border-l shadow-2xl',
              'border-gd-line bg-gd-overlay',
            )}
          >
            {/* Header */}
            <div className={cn(
              'flex shrink-0 items-center justify-between px-5 py-4 border-b',
              'border-gd-line',
            )}>
              <div className="flex items-center gap-2">
                <Filter className={cn('h-4 w-4', 'text-gd-fg-subtle')} />
                <h2 className={cn('text-sm font-bold', 'text-gd-fg')}>Filter Leads</h2>
                {filterActive && (
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-black">
                    {[draft.statuses.length > 0, draft.sources.length > 0, !!draft.lastContact, draft.hasPhone !== null, draft.hasEmail !== null, draft.hasNotes !== null].filter(Boolean).length}
                  </span>
                )}
              </div>
              <button type="button" onClick={onClose}
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-xl border transition',
                  'border-gd-line text-gd-fg-subtle hover:text-gd-fg',
                )}>
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
              {/* Status */}
              <FilterSection title="Status">
                <div className="flex flex-wrap gap-1.5">
                  {ALL_STATUSES.map(({ value, label }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => toggleStatus(value)}
                      className={cn(
                        'rounded-full px-3 py-1.5 text-xs font-semibold transition',
                        draft.statuses.includes(value)
                          ? 'bg-gd-success-soft text-gd-success border border-gd-success/30'
                          : 'border border-gd-line text-gd-fg-subtle hover:text-gd-fg-muted hover:border-gd-line-strong',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </FilterSection>

              {/* Source */}
              <FilterSection title="Source">
                <div className="flex flex-wrap gap-1.5">
                  {ALL_SOURCES.map(({ value, label }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => toggleSource(value)}
                      className={cn(
                        'rounded-full px-3 py-1.5 text-xs font-semibold transition',
                        draft.sources.includes(value)
                          ? 'bg-gd-info-soft text-gd-info border border-gd-info/30'
                          : 'border border-gd-line text-gd-fg-subtle hover:text-gd-fg-muted hover:border-gd-line-strong',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </FilterSection>

              {/* Last contacted */}
              <FilterSection title="Last Contacted">
                <div className="grid grid-cols-2 gap-1.5">
                  {LAST_CONTACT_OPTIONS.map(({ value, label }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, lastContact: value }))}
                      className={cn(
                        'rounded-xl px-3 py-2 text-xs font-semibold text-left transition',
                        draft.lastContact === value
                          ? 'bg-gd-accent-soft text-gd-accent-text border border-gd-accent-line'
                          : 'border border-gd-line text-gd-fg-subtle hover:text-gd-fg-muted hover:border-gd-line-strong',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </FilterSection>

              {/* Attributes */}
              <FilterSection title="Attributes">
                <div className="space-y-2">
                  {[
                    { label: 'Has email', field: 'hasEmail' as const },
                    { label: 'Has notes', field: 'hasNotes' as const },
                  ].map(({ label, field }) => (
                    <div key={field} className="flex items-center justify-between">
                      <span className={cn('text-sm', 'text-gd-fg-muted')}>{label}</span>
                      <div className="flex gap-1.5">
                        {(['Any', 'Yes', 'No'] as const).map((opt) => {
                          const val = opt === 'Any' ? null : opt === 'Yes';
                          const active = draft[field] === val;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setDraft((p) => ({ ...p, [field]: val }))}
                              className={cn(
                                'rounded-lg px-2.5 py-1 text-xs font-semibold transition',
                                active
                                  ? 'bg-gd-success-soft text-gd-success border border-gd-success/30'
                                  : 'border border-gd-line text-gd-fg-subtle hover:text-gd-fg-muted',
                              )}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </FilterSection>

              {/* Call attempts */}
              <FilterSection title="Call Attempts">
                <div className="flex items-center gap-3">
                  <div className="flex-1">
                    <label className="mb-1 block text-[10px] text-gd-fg-subtle">Min</label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={draft.minAttempts}
                      onChange={(e) => setDraft((p) => ({ ...p, minAttempts: Number(e.target.value) }))}
                      className={cn(
                        'w-full rounded-lg border px-3 py-2 text-[14px] transition-all duration-150',
                        'dash-input',
                      )}
                    />
                  </div>
                  <span className="mt-4 text-gd-fg-subtle">–</span>
                  <div className="flex-1">
                    <label className="mb-1 block text-[10px] text-gd-fg-subtle">Max</label>
                    <input
                      type="number"
                      min={0}
                      max={999}
                      value={draft.maxAttempts === 999 ? '' : draft.maxAttempts}
                      placeholder="Any"
                      onChange={(e) => setDraft((p) => ({ ...p, maxAttempts: e.target.value ? Number(e.target.value) : 999 }))}
                      className={cn(
                        'w-full rounded-lg border px-3 py-2 text-[14px] transition-all duration-150 placeholder:text-gd-fg-muted',
                        'dash-input',
                      )}
                    />
                  </div>
                </div>
              </FilterSection>
            </div>

            {/* Footer */}
            <div className={cn(
              'shrink-0 flex gap-2 border-t px-5 py-4',
              'border-gd-line',
            )}>
              <button
                type="button"
                onClick={reset}
                className={cn(
                  'px-4',
                  'dash-btn-ghost',
                )}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
              <button
                type="button"
                onClick={apply}
                disabled={!hasChanges}
                className={cn(
                  'flex-1',
                  'dash-btn-primary',
                )}
              >
                Apply Filters
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function FilterSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2.5 text-[11px] font-bold uppercase tracking-widest text-gd-fg-subtle">{title}</p>
      {children}
    </div>
  );
}
