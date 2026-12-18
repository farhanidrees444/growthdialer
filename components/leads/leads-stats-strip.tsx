'use client';

import { TrendingUp, Users, Phone, Target } from 'lucide-react';
import { StatTile } from '@/components/ui/stat-tile';
import { cn } from '@/lib/utils';

interface LeadsStats {
  total: number;
  contacted: number;
  connected: number;
  rate: number;
}

interface LeadsStatsStripProps {
  stats: LeadsStats;
  className?: string;
}

/** Four neutral KPI tiles summarising the lead list. */
export function LeadsStatsStrip({ stats, className }: LeadsStatsStripProps) {
  return (
    <div className={cn('grid grid-cols-2 gap-3 lg:grid-cols-4', className)}>
      <StatTile label="Total leads" value={stats.total} icon={Users} />
      <StatTile label="Contacted" value={stats.contacted} icon={Phone} />
      <StatTile label="Connected" value={stats.connected} icon={Target} />
      <StatTile label="Connect rate" value={`${stats.rate}%`} icon={TrendingUp} />
    </div>
  );
}
