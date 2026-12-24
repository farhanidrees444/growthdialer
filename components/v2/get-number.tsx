'use client';

import { track } from '@/lib/analytics/client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, CircleCheck, FileText, MapPin, X } from 'lucide-react';
import { getCountryCallingCode, type CountryCode } from 'libphonenumber-js';
import { Select } from '@/components/v2/controls';
import { Flag, PhoneNumber } from '@/components/v2/phone-number';
import { phoneInfo } from '@/lib/v2/phone-info';
import type { Reach } from '@/lib/v2/number-care';

interface AvailableNumber { phoneNumber: string; city: string; state: string; monthlyCost: number }
/** What a number in a country offers and asks for. */
interface Facts { country: string; available: boolean; monthly: number | null; calls: boolean; texts: boolean; needs: Array<{ label: string; kind: string }> }

const COUNTRIES = [
  { code: 'US', name: 'United States' }, { code: 'CA', name: 'Canada' }, { code: 'GB', name: 'United Kingdom' },
  { code: 'AU', name: 'Australia' }, { code: 'DE', name: 'Germany' }, { code: 'FR', name: 'France' },
  { code: 'ES', name: 'Spain' }, { code: 'IT', name: 'Italy' }, { code: 'NL', name: 'Netherlands' },
  { code: 'IE', name: 'Ireland' }, { code: 'SE', name: 'Sweden' }, { code: 'NZ', name: 'New Zealand' },
];
const nameOf = (code: string) => COUNTRIES.find((c) => c.code === code)?.name ?? code;
const dial = (code: string) => { try { return `+${getCountryCallingCode(code as CountryCode)}`; } catch { return ''; } };
const nanp = (country: string) => country === 'US' || country === 'CA';

/** Choosing a new number: by where the leads are, or by country and area code. `wish` starts with one place. */
export function GetNumber({ wish, reach, have, holds, onGot }: { wish: Reach | null; reach: Reach[]; have: number; holds: number; onGot: () => void }) {
  const home = wish?.country && COUNTRIES.some((c) => c.code === wish.country) ? wish.country : reach[0]?.country && COUNTRIES.some((c) => c.code === reach[0].country) ? reach[0].country : 'US';
  const [country, setCountry] = useState(home);
  const [areaCode, setAreaCode] = useState(wish?.areaCode ?? '');
  const [place, setPlace] = useState(wish?.place ?? '');
  const [facts, setFacts] = useState<Facts | null>(null);
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<AvailableNumber[] | null>(null);
  const [error, setError] = useState('');
  const [chosen, setChosen] = useState<string | null>(null);
  const [buying, setBuying] = useState(false);
  const [got, setGot] = useState<string | null>(null);
  const full = have >= holds;

  // Each country has its own rules: ask for them when the country changes.
  useEffect(() => {
    let alive = true;
    queueMicrotask(() => { if (alive) setFacts(null); });
    void fetch(`/api/v2/countries?country=${country}`, { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Facts | null) => { if (alive && data?.country === country) setFacts(data); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [country]);
  const blocked = Boolean(facts && (!facts.available || facts.needs.length > 0));

  const search = useCallback(async (inCountry: string, code: string) => {
    setSearching(true); setError(''); setResults(null); setChosen(null);
    try {
      const res = await fetch('/api/numbers/search', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ country: inCountry, areaCode: nanp(inCountry) ? code.trim() || undefined : undefined, type: 'local' }),
      });
      const data = (await res.json().catch(() => ({}))) as { numbers?: AvailableNumber[] };
      if (res.status === 404 || (res.ok && data.numbers?.length === 0)) setError(code ? `No numbers are free with ${code} right now. Try another area code nearby.` : 'No numbers are free there right now.');
      else if (!res.ok || !data.numbers) setError('We could not look for numbers. Try again.');
      else setResults(data.numbers);
    } catch { setError('We could not look for numbers. Check your connection.'); } finally { setSearching(false); }
  }, []);
  // Opened for one place: show its numbers straight away.
  const started = useRef(false);
  useEffect(() => {
    if (!wish || started.current || full) return;
    started.current = true;
    queueMicrotask(() => void search(home, wish.areaCode ?? ''));
  }, [wish, full, home, search]);

  const pickPlace = (r: Reach) => { const c = r.country ?? 'US'; setCountry(c); setAreaCode(r.areaCode ?? ''); setPlace(r.place); void search(c, r.areaCode ?? ''); };
  const get = async (n: AvailableNumber) => {
    setBuying(true); setError('');
    try {
      const res = await fetch('/api/numbers/purchase', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: n.phoneNumber, monthlyCost: n.monthlyCost, country, numberType: 'local' }),
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string; code?: string };
      if (!res.ok || !data.success) {
        setError(data.code === 'NUMBER_UNAVAILABLE' ? 'That number was just taken. Pick another one.'
          : data.code === 'PURCHASE_UNAVAILABLE' ? 'Getting a number is not possible right now. Try again later.'
            : data.error && res.status < 500 ? data.error : 'We could not get this number. Try again.');
        return;
      }
      track('number_claimed', { country, number_type: 'local' });
      setGot(n.phoneNumber);
      onGot();
    } catch { setError('We could not get this number. Check your connection.'); } finally { setBuying(false); }
  };

  if (got) {
    return (
      <div className="getn" role="status">
        <CircleCheck size={30} color="var(--ok)" aria-hidden="true" />
        <div><div className="h15">This number is yours</div><p className="mute m-0 mt-1">Your calls to people near it go out from here, and they can call you back on it.</p></div>
        <PhoneNumber value={got} copy className="big" />
      </div>
    );
  }
  if (full) return <div className="getn"><p className="m-0">Your plan holds {holds} {holds === 1 ? 'number' : 'numbers'}, and you have {have}.</p><Link href="/v2/billing" className="btn btn-lg btn-primary no-underline">See plans</Link></div>;
  const missing = reach.filter((r) => !r.mine && r.country && COUNTRIES.some((c) => c.code === r.country)).slice(0, 5);
  return (
    <div className="getn">
      {missing.length > 0 && (
        <div>
          <div className="h15" style={{ marginBottom: 10 }}>Where your leads are</div>
          <div className="getn-places">
            {missing.map((r) => <button key={r.place} type="button" aria-pressed={place === r.place} onClick={() => pickPlace(r)}><MapPin size={14} aria-hidden="true" />{r.place}<span className="num">{r.leads.toLocaleString()}</span></button>)}
          </div>
        </div>
      )}
      <form className="getn-form" onSubmit={(e) => { e.preventDefault(); setPlace(''); void search(country, areaCode); }}>
        <div className="formrow">Country
          <Select label="Country" value={country} onChange={(v) => { setCountry(v); setPlace(''); setAreaCode(''); setResults(null); setError(''); }} className="btn-wide btn-40" options={COUNTRIES.map((c) => ({ value: c.code, label: c.name, icon: <Flag code={c.code} width={22} />, hint: dial(c.code) }))} />
        </div>
        {nanp(country) && <label className="formrow">Area code<input inputMode="numeric" value={areaCode} onChange={(e) => { setAreaCode(e.target.value.replace(/\D/g, '').slice(0, 3)); setPlace(''); }} placeholder="Any" className="field num" style={{ minHeight: 40 }} /></label>}
        <button type="submit" className="btn btn-40" disabled={searching || blocked}>{searching ? 'Looking…' : 'Show numbers'}</button>
      </form>
      {facts && (!facts.available || !facts.calls || !facts.texts || facts.needs.length > 0) && (
        <div className="cfacts" role="status">
          <div className="cfacts-row"><Flag code={country} width={22} /><b>{nameOf(country)}</b>
            <span className="cfact" data-on={facts.calls}>{facts.calls ? <Check size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />}Calls</span>
            <span className="cfact" data-on={facts.texts}>{facts.texts ? <Check size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />}Texts{facts.texts ? '' : ' not on these numbers'}</span>
          </div>
          {!facts.available ? <p className="mute m-0">No numbers are free there right now.</p> : facts.needs.length > 0 && (
            <>
              <p className="m-0"><b className="font-semibold">Numbers there need {facts.needs.length} {facts.needs.length === 1 ? 'thing' : 'things'} from you first.</b> <span className="mute">Handing them in from here opens soon. Until then you can call {nameOf(country)} from the numbers you have.</span></p>
              <ul className="cneeds">{facts.needs.map((n) => <li key={n.label}><FileText size={14} color="var(--mute)" aria-hidden="true" />{n.label}</li>)}</ul>
            </>
          )}
        </div>
      )}
      {error && <div role="alert" className="text-[var(--bad)]">{error}</div>}
      {searching && <div aria-busy="true">{[0, 1, 2, 3].map((i) => <span key={i} className="skel" style={{ height: 18, width: `${70 - i * 8}%`, margin: '16px 0' }} />)}</div>}
      {results && (
        <ul className="getn-list">
          {results.map((n) => (
            <li key={n.phoneNumber} data-on={chosen === n.phoneNumber}>
              <label><input type="radio" name="new-number" checked={chosen === n.phoneNumber} onChange={() => { setChosen(n.phoneNumber); setError(''); }} /><b className="num">{phoneInfo(n.phoneNumber).text}</b><span className="mute">{[n.city, n.state].filter(Boolean).join(', ') || phoneInfo(n.phoneNumber).place}</span></label>
              {chosen === n.phoneNumber && <button type="button" className="btn btn-sm btn-primary" disabled={buying} onClick={() => void get(n)}>{buying ? 'Getting it…' : 'Get this number'}</button>}
            </li>
          ))}
        </ul>
      )}
      <p className="mute m-0 getn-plan">Numbers are part of your plan. You have {have} of {holds}.</p>
    </div>
  );
}
