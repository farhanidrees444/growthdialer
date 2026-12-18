import { motion } from 'framer-motion';
import { Search, Users, SkipForward } from 'lucide-react';
import LeadCard, { LeadRecord } from '@/components/dialer/LeadCard';

interface LeadQueueProps {
  leads: LeadRecord[];
  selectedLeadId: string | null;
  filterMode: 'Queue' | 'All Leads' | 'Hot Leads';
  onFilterChange: (mode: 'Queue' | 'All Leads' | 'Hot Leads') => void;
  searchValue: string;
  onSearchChange: (value: string) => void;
  onSelectLead: (lead: LeadRecord) => void;
  onCallLead: (phone: string, lead: LeadRecord) => void;
  onReorder: (draggedId: string, targetId: string) => void;
  onSkipNext: () => void;
  tabCounts: { queue: number; all: number; hot: number };
}

const TABS: {
  key: 'Queue' | 'All Leads' | 'Hot Leads';
  label: string;
  countKey: 'queue' | 'all' | 'hot';
}[] = [
  { key: 'Queue', label: 'Queue', countKey: 'queue' },
  { key: 'All Leads', label: 'All', countKey: 'all' },
  { key: 'Hot Leads', label: 'Hot', countKey: 'hot' },
];

export default function LeadQueue({
  leads,
  selectedLeadId,
  filterMode,
  onFilterChange,
  searchValue,
  onSearchChange,
  onSelectLead,
  onCallLead,
  onReorder,
  onSkipNext,
  tabCounts,
}: LeadQueueProps) {
  const handleDragStart = (event: React.DragEvent<HTMLDivElement>, id: string) => {
    event.dataTransfer.setData('text/plain', id);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>, targetId: string) => {
    event.preventDefault();
    const draggedId = event.dataTransfer.getData('text/plain');
    if (draggedId && draggedId !== targetId) onReorder(draggedId, targetId);
  };

  return (
    <aside className="flex h-full flex-col gap-3 rounded-2xl border border-gd-line bg-gd-hover p-4 backdrop-blur-xl">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gd-success-soft">
            <Users className="h-4 w-4 text-gd-success" />
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-widest text-gd-success">Lead Queue</p>
            <p className="text-xs font-semibold text-white">{leads.length} leads</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onSkipNext}
          title="Skip to next lead"
          className="flex items-center gap-1 rounded-lg border border-gd-line-strong bg-gd-hover px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-gd-fg-muted transition hover:border-gd-success/30 hover:text-gd-success"
        >
          <SkipForward className="h-3 w-3" />
          Skip
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gd-fg-subtle" />
        <input
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search leads…"
          className="w-full rounded-xl border border-gd-line bg-gd-hover py-2.5 pl-9 pr-4 text-xs text-white placeholder:text-gd-fg-subtle outline-none transition focus:border-gd-success/30 focus:bg-gd-hover"
        />
        {searchValue && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-gd-fg-subtle">
            {leads.length} results
          </span>
        )}
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 rounded-xl border border-gd-line bg-gd-sunken p-1">
        {TABS.map(({ key, label, countKey }) => (
          <button
            key={key}
            type="button"
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-[10px] font-semibold uppercase tracking-wider transition ${
              filterMode === key
                ? 'bg-gd-success-soft text-gd-success'
                : 'text-gd-fg-subtle hover:text-gd-fg-muted'
            }`}
            onClick={() => onFilterChange(key)}
          >
            <span>{label}</span>
            {tabCounts[countKey] > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold leading-none ${
                  filterMode === key
                    ? 'bg-gd-success-soft text-gd-success'
                    : 'bg-gd-line text-gd-fg-subtle'
                }`}
              >
                {tabCounts[countKey]}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Lead list */}
      <div className="flex-1 space-y-1.5 overflow-y-auto pr-0.5">
        {leads.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
            <div className="rounded-xl border border-dashed border-gd-line px-6 py-5">
              <p className="text-xs font-medium text-gd-fg-subtle">No leads match filter</p>
              {searchValue && (
                <p className="mt-1 text-[10px] text-gd-fg-subtle">Try clearing the search</p>
              )}
            </div>
          </div>
        ) : (
          leads.map((lead, i) => (
            <motion.div
              key={lead.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.035, 0.5) }}
            >
              <LeadCard
                lead={lead}
                selected={lead.id === selectedLeadId}
                onSelect={() => onSelectLead(lead)}
                onCall={onCallLead}
                onDragStart={handleDragStart}
                onDrop={handleDrop}
                onDragOver={(e) => e.preventDefault()}
              />
            </motion.div>
          ))
        )}
      </div>
    </aside>
  );
}
