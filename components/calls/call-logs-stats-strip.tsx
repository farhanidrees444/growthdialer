'use client';

import { PhoneIncoming, PhoneOutgoing, TrendingUp, Clock } from 'lucide-react';
import { StatTile } from '@/components/ui/stat-tile';
import { cn } from '@/lib/utils';

export interface CallLogsStats {
  todayTotal: number;
  inboundToday: number;
  outboundToday: number;
  connectRate: number;
  missedToday: number;
}

interface CallLogsStatsStripProps {
  stats: CallLogsStats;
  className?: string;
}

/** Today's call volume at a glance, as neutral KPI tiles. */
export function CallLogsStatsStrip({ stats, className }: CallLogsStatsStripProps) {
  return (
    <div className={cn('grid grid-cols-2 gap-3 lg:grid-cols-4', className)}>
      <StatTile label="Calls today" value={stats.todayTotal} icon={Clock} />
      <StatTile label="Inbound" value={stats.inboundToday} icon={PhoneIncoming} />
      <StatTile label="Outbound" value={stats.outboundToday} icon={PhoneOutgoing} />
      <StatTile
        label="Connect rate"
        value={`${stats.connectRate}%`}
        icon={TrendingUp}
        hint={stats.missedToday > 0 ? `${stats.missedToday} missed today` : undefined}
      />
    </div>
  );
}
