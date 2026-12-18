'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Phone, Plus,
  CheckCircle2, Loader2, AlertCircle, ChevronDown,
  X, Search, Signal, ArrowRight, MapPin,
} from 'lucide-react';
import CountryCard from '@/components/numbers/country-card';
import AvailableNumberCard from '@/components/numbers/available-number-card';
import CountryFlag from '@/components/numbers/country-flag';
import { MyNumbersPanel } from '@/components/numbers/my-numbers-panel';
import { PageHeader } from '@/components/ui/page-header';
import {
  TELNYX_COUNTRIES, POPULAR_COUNTRIES, NUMBER_TYPE_LABELS,
  type TelnyxCountry,
} from '@/lib/telnyx-countries';
import { track } from '@/lib/analytics/client';

// ─── Types ────────────────────────────────────────────────────────────────────

interface AvailableNumber {
  phoneNumber: string;
  type: string;
  city: string;
  state: string;
  monthlyCost: number;
  currency: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtPhone(phone: string): string {
  const m = phone.match(/^\+1(\d{3})(\d{3})(\d{4})$/);
  if (m) return `+1 (${m[1]}) ${m[2]}-${m[3]}`;
  return phone;
}

// ─── Region ordering for Buy New ─────────────────────────────────────────────

const REGION_ORDER = [
  'North America', 'Europe', 'Asia Pacific', 'Latin America', 'Africa & Middle East',
] as const;

// ─── Buy New tab ──────────────────────────────────────────────────────────────

interface BuyNewPrefill {
  /** ISO country from a deep link (e.g. onboarding). Overrides IP detection. */
  country?: string;
  /** 3-digit area code to pre-fill and search immediately. */
  areaCode?: string;
}

function prefillCountry(code: string | undefined): TelnyxCountry | null {
  if (!code) return null;
  return TELNYX_COUNTRIES.find((c) => c.code === code.toUpperCase() && c.is_live) ?? null;
}

function BuyNew({ onPurchased, prefill }: { onPurchased: () => void; prefill?: BuyNewPrefill }) {
  const prefilledCountry = prefillCountry(prefill?.country);
  const prefilledAreaCode =
    prefilledCountry?.supportsAreaCode && /^\d{3}$/.test(prefill?.areaCode ?? '') ? prefill!.areaCode! : '';
  const [detectedCountry, setDetectedCountry] = useState<string | null>(null);
  const [selectedCountry, setSelectedCountry] = useState<TelnyxCountry>(prefilledCountry ?? POPULAR_COUNTRIES[0]);
  const [showAllCountries, setShowAllCountries] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');
  const [type, setType] = useState<'local' | 'toll_free' | 'mobile' | 'national'>('local');
  const [areaCode, setAreaCode] = useState(prefilledAreaCode);
  const [locality, setLocality] = useState('');
  const [numberContains, setNumberContains] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<AvailableNumber[] | null>(null);
  const [buyingPhone, setBuyingPhone] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const hasDetected = useRef(false);

  useEffect(() => {
    if (hasDetected.current) return;
    hasDetected.current = true;
    fetch('https://ipapi.co/json/')
      .then((r) => r.json())
      .then((data: { country_code?: string }) => {
        const code = data?.country_code;
        if (!code) return;
        setDetectedCountry(code);
        if (prefilledCountry) return; // deep link wins over IP detection
        const found = TELNYX_COUNTRIES.find((c) => c.code === code && c.is_live);
        if (found) setSelectedCountry(found);
      })
      .catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps -- run once on mount
  }, []);

  useEffect(() => {
    if (!selectedCountry.types.includes(type as never)) {
      setType(selectedCountry.types[0] as typeof type);
    }
    setResults(null);
  }, [selectedCountry, type]);

  const baseList = showAllCountries ? TELNYX_COUNTRIES : POPULAR_COUNTRIES;
  const filteredCountries = countrySearch
    ? TELNYX_COUNTRIES.filter(
        (c) =>
          c.name.toLowerCase().includes(countrySearch.toLowerCase()) ||
          c.code.toLowerCase().includes(countrySearch.toLowerCase()),
      )
    : baseList;

  const groupedCountries =
    showAllCountries && !countrySearch
      ? REGION_ORDER.map((region) => ({
          region,
          countries: TELNYX_COUNTRIES.filter((c) => c.region === region),
        })).filter((g) => g.countries.length > 0)
      : [];

  async function handleSearch(overrides?: { areaCode?: string }) {
    const searchAreaCode = overrides?.areaCode ?? areaCode;
    setSearching(true); setSearchError(null); setResults(null);
    try {
      const res = await fetch('/api/numbers/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          country: selectedCountry.code,
          areaCode: searchAreaCode || undefined,
          locality: locality || undefined,
          numberContains: numberContains || undefined,
          type,
        }),
      });
      const data = await res.json() as { numbers?: AvailableNumber[]; error?: string };
      if (data.error) setSearchError(data.error);
      else setResults(data.numbers ?? []);
    } catch {
      setSearchError('Could not search for phone numbers');
    } finally { setSearching(false); }
  }

  // Deep-linked with an area code: show matching numbers right away. Search only —
  // nothing is purchased until the user clicks Buy on a specific number.
  const autoSearched = useRef(false);
  useEffect(() => {
    if (autoSearched.current || !prefilledAreaCode) return;
    autoSearched.current = true;
    void handleSearch({ areaCode: prefilledAreaCode });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, for the deep-link prefill
  }, []);

  async function handleBuy(num: AvailableNumber) {
    setBuyingPhone(num.phoneNumber);
    try {
      const res = await fetch('/api/numbers/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phoneNumber: num.phoneNumber,
          monthlyCost: num.monthlyCost,
          country: selectedCountry.code,
          numberType: type,
        }),
      });
      const data = await res.json() as { success?: boolean; error?: string };
      if (data.error) setSearchError(data.error);
      else {
        track('number_claimed', { country: selectedCountry.code, number_type: String(type) });
        setSuccessMsg(`${fmtPhone(num.phoneNumber)} purchased successfully!`);
        setResults((prev) => prev?.filter((r) => r.phoneNumber !== num.phoneNumber) ?? null);
        onPurchased();
        setTimeout(() => setSuccessMsg(null), 5000);
      }
    } catch {
      setSearchError('Could not purchase number');
    } finally { setBuyingPhone(null); }
  }

  return (
    <div className="max-w-3xl space-y-5">
      {prefilledAreaCode && (
        <div className="flex items-start gap-2 rounded-xl border border-gd-accent-line bg-gd-accent-soft px-4 py-3 text-sm text-gd-accent-text">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            Showing numbers in area code <strong className="font-semibold">{prefilledAreaCode}</strong> based on your timezone.
            Change the filters below any time — nothing is purchased until you choose a number.
          </span>
        </div>
      )}
      <AnimatePresence>
        {successMsg && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
            className="flex items-center gap-2 rounded-xl border border-gd-success/30 bg-gd-success-soft px-4 py-3 text-sm text-gd-success">
            <CheckCircle2 className="h-4 w-4 shrink-0" /> {successMsg}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Step 1: Country */}
      <div className="dash-card p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gd-accent-soft text-[11px] font-bold text-gd-accent-text">1</div>
            <span className="text-sm font-semibold text-white">Select Country</span>
          </div>
          {detectedCountry && (
            <span className="flex items-center gap-1.5 text-[11px] text-gd-fg-subtle">
              <div className="h-3 w-4 overflow-hidden rounded-[2px]"><CountryFlag code={detectedCountry} /></div>
              Detected: {detectedCountry}
            </span>
          )}
        </div>
        <div className="relative mb-3">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gd-fg-subtle" />
          <input
            type="text" value={countrySearch}
            onChange={(e) => { setCountrySearch(e.target.value); if (e.target.value) setShowAllCountries(true); }}
            placeholder="Search countries…"
            className="dash-input w-full py-2 pl-9 pr-3"
          />
          {countrySearch && (
            <button type="button" onClick={() => setCountrySearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gd-fg-subtle hover:text-gd-fg-muted">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {!countrySearch && !showAllCountries && (
          <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-gd-fg-subtle">Popular</p>
        )}
        {(!showAllCountries || countrySearch) && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {filteredCountries.map((c) => (
              <CountryCard key={c.code} country={c} selected={selectedCountry.code === c.code}
                onClick={() => { if (c.is_live) { setSelectedCountry(c); setCountrySearch(''); } }} />
            ))}
          </div>
        )}
        {showAllCountries && !countrySearch && (
          <div className="space-y-4">
            {groupedCountries.map((group) => (
              <div key={group.region}>
                <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-gd-fg-subtle">{group.region}</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {group.countries.map((c) => (
                    <CountryCard key={c.code} country={c} selected={selectedCountry.code === c.code}
                      onClick={() => { if (c.is_live) setSelectedCountry(c); }} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        {!countrySearch && (
          <button type="button" onClick={() => setShowAllCountries((v) => !v)}
            className="mt-3 flex w-full items-center justify-center gap-1.5 py-2 text-[11px] font-semibold text-gd-fg-subtle transition hover:text-gd-fg-muted">
            {showAllCountries ? 'Show fewer countries' : `Show all ${TELNYX_COUNTRIES.length} countries`}
            <ChevronDown className={`h-3 w-3 transition-transform ${showAllCountries ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>

      {/* Step 2: Number Type */}
      <div className="dash-card p-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gd-accent-soft text-[11px] font-bold text-gd-accent-text">2</div>
          <span className="text-sm font-semibold text-white">Number Type</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {(['local', 'toll_free', 'mobile', 'national'] as const).map((t) => {
            const supported = selectedCountry.types.includes(t);
            return (
              <button key={t} type="button" disabled={!supported} onClick={() => setType(t)}
                className={`rounded-xl border px-4 py-2 text-xs font-semibold transition-all ${
                  type === t && supported
                    ? 'border-gd-accent-line bg-gd-accent-soft text-gd-accent-text'
                    : supported
                    ? 'border-gd-line bg-gd-hover text-gd-fg-muted hover:border-gd-line-strong hover:text-gd-fg'
                    : 'cursor-not-allowed border-gd-line text-gd-fg-subtle'
                }`}>
                {NUMBER_TYPE_LABELS[t]}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[10px] text-gd-fg-subtle">
          {selectedCountry.name} supports: {selectedCountry.types.map((t) => NUMBER_TYPE_LABELS[t]).join(', ')}
        </p>
      </div>

      {/* Step 3: Filters */}
      <div className="dash-card p-5">
        <div className="flex items-center gap-2 mb-4">
          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gd-line text-[11px] font-bold text-gd-fg-subtle">3</div>
          <span className="text-sm font-semibold text-white">Filters</span>
          <span className="rounded-full bg-gd-hover px-2 py-0.5 text-[10px] text-gd-fg-subtle">Optional</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {selectedCountry.supportsAreaCode && (
            <div className="space-y-1.5">
              <label htmlFor="numbers-area-code" className="text-[11px] font-medium text-gd-fg-subtle">Area Code</label>
              <input
                id="numbers-area-code"
                type="text" inputMode="numeric" value={areaCode}
                onChange={(e) => setAreaCode(e.target.value.replace(/\D/g, '').slice(0, 3))}
                placeholder="e.g. 415" maxLength={3}
                className="dash-input w-full px-3 py-2"
              />
            </div>
          )}
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-gd-fg-subtle">City / Region</label>
            <input
              type="text" value={locality} onChange={(e) => setLocality(e.target.value)} placeholder="e.g. New York"
              className="dash-input w-full px-3 py-2"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-gd-fg-subtle">Number Contains</label>
            <input
              type="text" value={numberContains}
              onChange={(e) => setNumberContains(e.target.value.replace(/\D/g, ''))}
              placeholder="e.g. 777"
              className="dash-input w-full px-3 py-2"
            />
          </div>
        </div>
      </div>

      {/* Search button */}
      <button type="button" onClick={() => void handleSearch()} disabled={searching}
        className="dash-btn-primary w-full">
        {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
        <span className="flex items-center gap-1.5">
          Search Available Numbers in
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-3.5 w-5 overflow-hidden rounded-[2px]">
              <CountryFlag code={selectedCountry.code} />
            </span>
            {selectedCountry.name}
          </span>
        </span>
      </button>

      {/* Error */}
      {searchError && (
        <div className="flex items-center gap-2 rounded-xl border border-gd-danger/30 bg-gd-danger-soft px-4 py-3 text-sm text-gd-danger">
          <AlertCircle className="h-4 w-4 shrink-0" /> {searchError}
        </div>
      )}

      {/* Skeleton */}
      {searching && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="dash-skeleton h-24" aria-hidden />
          ))}
        </div>
      )}

      {/* Results */}
      {results !== null && !searching && (
        results.length === 0
          ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-gd-line bg-gd-hover py-14 text-center">
              <Signal className="h-8 w-8 text-gd-fg-subtle" />
              <p className="text-sm font-semibold text-gd-fg-muted">No numbers found</p>
              <p className="text-xs text-gd-fg-subtle">Try a different area code or remove the filters.</p>
            </div>
          ) : (
            <motion.div
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              initial="hidden" animate="show"
              variants={{ hidden: {}, show: { transition: { staggerChildren: 0.04 } } }}
            >
              {results.map((num) => (
                <AvailableNumberCard
                  key={num.phoneNumber}
                  num={num}
                  countryCode={selectedCountry.code}
                  buyingPhone={buyingPhone}
                  onBuy={handleBuy}
                />
              ))}
            </motion.div>
          )
      )}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function NumbersPage() {
  return (
    <Suspense fallback={null}>
      <NumbersPageContent />
    </Suspense>
  );
}

function NumbersPageContent() {
  const searchParams = useSearchParams();
  const fromOnboarding = searchParams.get('from') === 'onboarding';
  const [prefill] = useState<BuyNewPrefill>(() => ({
    country: searchParams.get('country') ?? undefined,
    areaCode: searchParams.get('areaCode') ?? undefined,
  }));
  const [tab, setTab] = useState<'my' | 'buy'>(() => (searchParams.get('tab') === 'buy' ? 'buy' : 'my'));
  const [purchasedThisVisit, setPurchasedThisVisit] = useState(false);
  const [refreshSignal, setRefreshSignal] = useState(0);

  function handlePurchased() {
    setPurchasedThisVisit(true);
    setRefreshSignal((s) => s + 1);
    setTab('my');
  }

  return (
    <main className="flex-1 overflow-y-auto px-4 py-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <PageHeader
          title="Caller IDs"
          description="Buy lines, verify deliverability, and let GrowthDialer rotate automatically — calm monitoring, alerts only when it matters."
          icon={Phone}
          badge="Protected"
        >
          {tab === 'my' && (
            <button
              type="button"
              onClick={() => setTab('buy')}
              className="dash-btn-primary"
            >
              <Plus className="h-4 w-4" /> Add number
            </button>
          )}
        </PageHeader>

        <div className="mb-8 inline-flex rounded-xl border border-gd-line bg-gd-hover p-1">
          {([
            { key: 'my', label: 'Your lines' },
            { key: 'buy', label: 'Add new' },
          ] as const).map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`dash-press rounded-lg px-5 py-2 text-sm font-semibold transition-all ${
                tab === key
                  ? 'bg-gd-accent-soft text-violet-100 shadow-sm'
                  : 'text-gd-fg-subtle hover:text-gd-fg-muted'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {fromOnboarding && purchasedThisVisit && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gd-success/30 bg-gd-success-soft px-4 py-3 text-sm text-gd-success">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
              Your caller ID is ready.
            </span>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg bg-gd-success-soft px-3 py-1.5 text-xs font-semibold text-emerald-100 transition hover:bg-gd-success-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
            >
              Continue setup <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </div>
        )}

        {tab === 'my' ? (
          <MyNumbersPanel refreshSignal={refreshSignal} onBuyNew={() => setTab('buy')} />
        ) : (
          <BuyNew onPurchased={handlePurchased} prefill={prefill} />
        )}
      </div>
    </main>
  );
}
