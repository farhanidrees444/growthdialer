'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, X, ArrowDownUp, ChevronDown, Filter,
  Flame, Clock, ArrowDownAZ, Globe, Users,
} from 'lucide-react';
import { PremiumEmptyState } from '@/components/ui/premium-empty-state';
import { useLeads } from '@/contexts/leads-context';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
import { QueueLeadCard } from './queue-lead-card';
import type { LeadRecord } from '@/lib/dialer/dialer-types';
import { useWorkspace } from '@/contexts/workspace-context';

type QueueTab = 'queue' | 'hot' | 'callbacks';
type SortKey = 'priority' | 'recent' | 'az' | 'tz_safe';

interface FilterState {
  hasPhone: boolean;
  tzSafe: boolean;
  hasNotes: boolean;
  hot: boolean;
  callbacks: boolean;
  recentlyContacted: boolean;
}

const DEFAULT_FILTERS: FilterState = {
  hasPhone: true,
  tzSafe: false,
  hasNotes: false,
  hot: false,
  callbacks: false,
  recentlyContacted: false,
};

const SORT_LABELS: Record<SortKey, string> = {
  priority: 'Priority',
  recent: 'Recently Added',
  az: 'A → Z',
  tz_safe: 'Timezone Safe',
};

const SORT_OPTIONS: { id: SortKey; label: string; Icon: React.ComponentType<{ size: number }> }[] = [
  { id: 'priority', label: 'Priority', Icon: Flame },
  { id: 'recent', label: 'Recently Added', Icon: Clock },
  { id: 'az', label: 'A → Z', Icon: ArrowDownAZ },
  { id: 'tz_safe', label: 'Timezone Safe', Icon: Globe },
];

const FILTER_OPTIONS: { id: keyof FilterState; label: string }[] = [
  { id: 'hasPhone', label: 'Has phone number' },
  { id: 'tzSafe', label: 'Timezone safe to call' },
  { id: 'hot', label: 'Hot leads only' },
  { id: 'callbacks', label: 'Scheduled callbacks' },
  { id: 'hasNotes', label: 'Has notes' },
  { id: 'recentlyContacted', label: 'Contacted in last 7 days' },
];

interface QueueCounts { queue: number; hot: number; callbacks: number }

interface QueueColumnProps {
  selectedLeadId?: string;
  onSelectLead: (lead: LeadRecord) => void;
  searchRef?: React.RefObject<HTMLInputElement | null>;
  onCountsChange?: (counts: QueueCounts) => void;
  onLeadsChange?: (leads: LeadRecord[]) => void;
}

export function QueueColumn({ selectedLeadId, onSelectLead, searchRef, onCountsChange, onLeadsChange }: QueueColumnProps) {
  const { apiFetch } = useWorkspace();
  const { setImportOpen } = useLeads();
  const [tab, setTab] = useState<QueueTab>('queue');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sort, setSort] = useState<SortKey>('priority');
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [counts, setCounts] = useState<QueueCounts>({ queue: 0, hot: 0, callbacks: 0 });
  const [loading, setLoading] = useState(true);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onCountsRef = useRef(onCountsChange);
  onCountsRef.current = onCountsChange;
  const onLeadsRef = useRef(onLeadsChange);
  onLeadsRef.current = onLeadsChange;

  // Restore queue UI from localStorage on mount
  useEffect(() => {
    try {
      const savedTab = localStorage.getItem('dialer-tab');
      if (savedTab === 'queue' || savedTab === 'hot' || savedTab === 'callbacks') {
        setTab(savedTab);
      }
      const savedSort = localStorage.getItem('dialer-sort');
      if (savedSort && savedSort in SORT_LABELS) setSort(savedSort as SortKey);
      const savedFilters = localStorage.getItem('dialer-filters');
      if (savedFilters) setFilters({ ...DEFAULT_FILTERS, ...JSON.parse(savedFilters) });
      const savedSearch = localStorage.getItem('dialer-search');
      if (savedSearch) setSearch(savedSearch);
    } catch { /* ignore parse errors */ }
  }, []);

  useEffect(() => { localStorage.setItem('dialer-tab', tab); }, [tab]);
  useEffect(() => { localStorage.setItem('dialer-sort', sort); }, [sort]);
  useEffect(() => { localStorage.setItem('dialer-filters', JSON.stringify(filters)); }, [filters]);
  useEffect(() => { localStorage.setItem('dialer-search', search); }, [search]);

  // Debounce search
  useEffect(() => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(debounceRef.current);
  }, [search]);

  // Number of active non-default filters (hasPhone is default, not counted)
  const activeFilterCount = Object.entries(filters)
    .filter(([key, val]) => key !== 'hasPhone' && val === true).length;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        tab,
        sort: sort === 'tz_safe' ? 'priority' : sort,
        search: debouncedSearch,
        filters: JSON.stringify(filters),
      });
      const res = await apiFetch(`/api/dialer/queue?${params}`);
      if (!res.ok) return;
      const data = await res.json() as { leads: LeadRecord[]; counts: QueueCounts };
      setLeads(data.leads);
      setCounts(data.counts);
      onCountsRef.current?.(data.counts);
      onLeadsRef.current?.(data.leads);
    } catch { /* silent */ } finally {
      setLoading(false);
    }
  }, [tab, sort, debouncedSearch, filters, apiFetch]);

  useEffect(() => { load(); }, [load]);

  const displayLeads = leads;

  const tabDefs: { key: QueueTab; label: string; count: number }[] = [
    { key: 'queue', label: 'Queue', count: counts.queue },
    { key: 'hot', label: 'Hot', count: counts.hot },
    { key: 'callbacks', label: 'Callbacks', count: counts.callbacks },
  ];

  return (
    <div className="flex h-full flex-col bg-gd-panel">

      {/* Search */}
      <div className="px-3 pt-3 pb-2">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gd-fg-subtle" />
          <input
            ref={searchRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search leads..."
            className="dash-input h-8 w-full py-1.5 pl-8 pr-8 text-[13px]"
            aria-label="Search queue"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded text-gd-fg-subtle transition-colors duration-200 hover:text-gd-fg-muted outline-none focus-visible:shadow-[var(--gd-ring)]"
              aria-label="Clear search"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="relative flex gap-0 px-3 pb-2 border-b border-gd-line">
        {tabDefs.map(({ key, label, count }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`relative flex-1 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-all duration-200 outline-none focus-visible:shadow-[var(--gd-ring)] ${
              tab === key ? 'text-gd-fg' : 'text-gd-fg-subtle hover:text-gd-fg-muted'
            }`}
          >
            {label}
            {count > 0 && (
              <span className={`text-[10px] tabular-nums ${tab === key ? 'text-gd-fg-muted' : 'text-gd-fg-subtle'}`}>
                {count}
              </span>
            )}
            {tab === key && (
              <motion.div
                layoutId="queue-tab-indicator"
                className="absolute -bottom-2 left-2 right-2 h-0.5 rounded-full bg-gd-accent"
                transition={{ type: 'spring', stiffness: 200, damping: 25 }}
              />
            )}
          </button>
        ))}
      </div>

      {/* Sort + Filter row — now above the list */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-gd-line">

        {/* Sort dropdown */}
        <Popover>
          <PopoverTrigger className="flex items-center gap-1.5 text-xs text-gd-fg-muted hover:text-gd-fg px-2 py-1 rounded-lg hover:bg-gd-line transition-all duration-200 outline-none focus-visible:shadow-[var(--gd-ring)]">
            <ArrowDownUp size={12} />
            {SORT_LABELS[sort]}
            <ChevronDown size={10} />
          </PopoverTrigger>
          <PopoverContent
            align="start"
            side="bottom"
            className="w-48 p-1 bg-gd-panel border-gd-line-strong backdrop-blur-xl"
          >
            {SORT_OPTIONS.map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => setSort(id)}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-all ${
                  sort === id
                    ? 'bg-gd-info-soft text-gd-info'
                    : 'text-gd-fg-muted hover:bg-gd-line'
                }`}
              >
                <Icon size={14} />
                {label}
              </button>
            ))}
          </PopoverContent>
        </Popover>

        {/* Filter dropdown */}
        <Popover>
          <PopoverTrigger className="flex items-center gap-1.5 text-xs text-gd-fg-muted hover:text-gd-fg px-2 py-1 rounded-lg hover:bg-gd-line transition-all duration-200 outline-none focus-visible:shadow-[var(--gd-ring)]">
            <Filter size={12} />
            Filter
            {activeFilterCount > 0 && (
              <span className="ml-0.5 rounded-full border border-gd-info/30 bg-gd-hover px-1.5 py-0.5 text-[10px] tabular-nums text-gd-info">
                {activeFilterCount}
              </span>
            )}
          </PopoverTrigger>
          <PopoverContent
            align="end"
            side="bottom"
            className="w-56 p-3 bg-gd-panel border-gd-line-strong backdrop-blur-xl"
          >
            <p className="text-[10px] tracking-widest text-gd-fg-subtle mb-2 uppercase">Filters</p>
            <div className="space-y-0.5">
              {FILTER_OPTIONS.map(({ id, label }) => (
                <label
                  key={id}
                  className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-gd-line cursor-pointer transition-colors duration-200"
                >
                  <input
                    type="checkbox"
                    checked={filters[id]}
                    onChange={(e) => setFilters((prev) => ({ ...prev, [id]: e.target.checked }))}
                    className="w-3.5 h-3.5 rounded border-gd-line-strong bg-gd-hover accent-cyan-500 outline-none focus-visible:shadow-[var(--gd-ring)]"
                  />
                  <span className="text-sm text-gd-fg">{label}</span>
                </label>
              ))}
            </div>
            {activeFilterCount > 0 && (
              <button
                onClick={() => setFilters(DEFAULT_FILTERS)}
                className="w-full border-t border-gd-line mt-2.5 pt-2 text-xs text-gd-fg-subtle transition-colors duration-200 hover:text-gd-fg-muted outline-none focus-visible:shadow-[var(--gd-ring)]"
              >
                Clear all filters
              </button>
            )}
          </PopoverContent>
        </Popover>

      </div>

      {/* Lead list — flex-1 fills remaining height, no empty space at bottom */}
      <div className="flex-1 overflow-y-auto px-2 py-2 scrollbar-hide">
        {loading ? (
          <div className="space-y-2 px-1">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="relative h-[76px] overflow-hidden rounded-xl border border-gd-line bg-gd-hover">
                                <motion.div
                  aria-hidden
                  className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-gd-hover to-transparent"
                  initial={{ x: '-120%' }}
                  animate={{ x: '240%' }}
                  transition={{ duration: 1.7, repeat: Infinity, ease: 'linear' }}
                />
                <div className="flex h-full items-center gap-3 px-3">
                  <div className="h-10 w-10 rounded-full bg-gd-hover" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-2/3 rounded-full bg-gd-hover" />
                    <div className="h-2.5 w-1/2 rounded-full bg-gd-hover" />
                  </div>
                  <div className="h-5 w-14 rounded-full bg-gd-hover" />
                </div>
              </div>
            ))}
          </div>
        ) : displayLeads.length === 0 ? (
          debouncedSearch ? (
            <div className="flex flex-col items-center justify-center h-32 text-center px-4">
              <p className="text-sm text-gd-fg-subtle">No results</p>
            </div>
          ) : tab === 'queue' ? (
            <PremiumEmptyState
              icon={Users}
              scene="dialer"
              accent="violet"
              compact
              title="Queue is empty"
              description="Import leads with phone numbers to build a queue. You can also manage leads manually before starting a call session."
              primaryAction={{ label: 'Import CSV', onClick: () => setImportOpen(true) }}
              secondaryAction={{ label: 'View leads', href: '/leads' }}
              tertiaryAction={{ label: 'Claim caller ID', href: '/numbers' }}
            />
          ) : (
            <PremiumEmptyState
              icon={tab === 'hot' ? Flame : Clock}
              scene={tab === 'hot' ? 'leads' : 'calls'}
              accent="violet"
              compact
              title={tab === 'hot' ? 'No hot leads' : 'No callbacks due'}
              description={tab === 'hot'
                ? 'Tag high-intent leads as hot from the Leads page.'
                : 'Scheduled callbacks will show up here when due.'}
            />
          )
        ) : (
          <AnimatePresence initial={false} mode="popLayout">
            {displayLeads.map((lead, index) => (
              <QueueLeadCard
                key={lead.id}
                lead={lead}
                index={index}
                selected={lead.id === selectedLeadId}
                onClick={() => onSelectLead(lead)}
              />
            ))}
          </AnimatePresence>
        )}
      </div>

    </div>
  );
}
