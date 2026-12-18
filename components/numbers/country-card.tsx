'use client';

import { CheckCircle2 } from 'lucide-react';
import CountryFlag from './country-flag';
import type { TelnyxCountry } from '@/lib/telnyx-countries';
import { calculateRetailPrice } from '@/lib/pricing/calculate-price';

interface CountryCardProps {
  country: TelnyxCountry;
  selected: boolean;
  onClick: () => void;
}

export default function CountryCard({ country, selected, onClick }: CountryCardProps) {
  if (!country.is_live) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-gd-line bg-gd-hover px-3.5 py-3 opacity-50 cursor-not-allowed">
        <div className="h-7 w-10 shrink-0 overflow-hidden rounded-sm">
          <CountryFlag code={country.code} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-gd-fg-subtle">{country.name}</p>
          <span className="inline-block rounded-full bg-slate-700/60 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-gd-fg-subtle">
            Coming Soon
          </span>
        </div>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-all ${
        selected
          ? 'border-gd-success/30 bg-gd-success-soft shadow-gd-2'
          : 'border-gd-line bg-gd-hover hover:border-gd-line-strong hover:bg-gd-line'
      }`}
    >
      <div className="h-7 w-10 shrink-0 overflow-hidden rounded-sm">
        <CountryFlag code={country.code} />
      </div>
      <div className="min-w-0 flex-1">
        <p className={`truncate text-sm font-semibold ${selected ? 'text-gd-fg' : 'text-gd-fg-muted'}`}>
          {country.name}
        </p>
        <div className="flex items-center gap-1.5 mt-0.5">
          <span className="inline-block rounded-full bg-gd-success-soft px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-emerald-500">
            Available
          </span>
          <span className="text-[10px] text-gd-fg-subtle">from ${calculateRetailPrice(country.price).toFixed(2)}/mo</span>
        </div>
      </div>
      {selected && (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-gd-success" />
      )}
    </button>
  );
}
