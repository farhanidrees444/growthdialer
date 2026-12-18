'use client';

import Link from 'next/link';
import { Phone, Upload } from 'lucide-react';
import { useLeads } from '@/contexts/leads-context';

interface DashboardHeroProps {
  greeting: string;
  firstName: string;
  dateStr: string;
  /** Slim greeting only — used while the activation checklist is the page hero. */
  compact?: boolean;
}

/** Dashboard page header: greeting, date, and the two actions that start a session. */
export function DashboardHero({ greeting, firstName, dateStr, compact = false }: DashboardHeroProps) {
  const { setImportOpen } = useLeads();

  return (
    <header className="flex flex-col gap-4 px-4 pb-5 pt-6 sm:flex-row sm:items-end sm:justify-between sm:px-6 lg:px-8">
      <div className="min-w-0">
        <h1 className="font-display text-[24px] font-semibold leading-tight tracking-[-0.02em] text-gd-fg">
          {greeting}
          {firstName ? `, ${firstName}` : ''}
        </h1>
        <p className="mt-1 text-[13.5px] text-gd-fg-muted">
          {compact ? `${dateStr}. Let’s get you to your first live call.` : `${dateStr}. Here’s how today is going.`}
        </p>
      </div>

      {!compact && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="dash-btn-ghost h-9 px-3.5 text-[13px]"
          >
            <Upload className="h-4 w-4" aria-hidden />
            Import leads
          </button>
          <Link href="/dialer" className="dash-btn-primary h-9 px-3.5 text-[13px]">
            <Phone className="h-4 w-4" aria-hidden />
            Start dialing
          </Link>
        </div>
      )}
    </header>
  );
}
