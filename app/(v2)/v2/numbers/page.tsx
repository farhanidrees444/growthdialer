'use client';

import { useInsights } from '@/components/v2/use-insights';
import { formatDuration } from '@/lib/v2/call-view';
import { useNav } from '@/components/v2/nav-context';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Check, CircleAlert, Ellipsis, FileText, Hash, MessageSquare, Search, X } from 'lucide-react';
import { getCountryCallingCode, type CountryCode } from 'libphonenumber-js';
import { toast } from 'sonner';
import { LoadError, PageHeader } from '@/components/v2/ui';
import { Menu, MenuItem, Select } from '@/components/v2/controls';
import { Flag, PhoneNumber } from '@/components/v2/phone-number';
import { countryName, phoneInfo } from '@/lib/v2/phone-info';

interface OwnedNumber {
  id: string;
  phone_number: string;
  label: string | null;
  is_default: boolean;
  monthly_cost: number | null;
  presentation_label?: string | null;
  presentation_tier?: string | null;
  health_insight?: string | null;
  stats: { total_calls: number; connect_rate: number; calls_today: number; daily_cap: number };
  settings: { inbound_forward_number: string | null };
}
interface AvailableNumber { phoneNumber: string; city: string; state: string; monthlyCost: number }

const COUNTRIES = [
  { code: 'US', name: 'United States' }, { code: 'CA', name: 'Canada' }, { code: 'GB', name: 'United Kingdom' },
  { code: 'AU', name: 'Australia' }, { code: 'DE', name: 'Germany' }, { code: 'FR', name: 'France' },
  { code: 'ES', name: 'Spain' }, { code: 'IT', name: 'Italy' }, { code: 'NL', name: 'Netherlands' },
  { code: 'IE', name: 'Ireland' }, { code: 'SE', name: 'Sweden' }, { code: 'NZ', name: 'New Zealand' },
];
/** What a number in a country costs, offers and asks for. */
interface Facts { country: string; available: boolean; monthly: number | null; calls: boolean; texts: boolean; needs: Array<{ label: string; kind: string }> }
const dial = (code: string) => { try { return `+${getCountryCallingCode(code as CountryCode)}`; } catch { return ''; } };

const pretty = (phone: string) => phoneInfo(phone).text;
/** What the carriers' view of a number means, in plain words. */
function health(n: OwnedNumber): { color: string; label: string; why?: string } {
  const tier = n.presentation_tier;
  if (n.stats.calls_today >= n.stats.daily_cap) return { color: 'var(--wait)', label: 'Resting' };
  if (tier === 'flagged' || tier === 'blocked') return { color: 'var(--bad)', label: n.presentation_label?.trim() || 'Marked as spam' };
  if (tier === 'watch') return { color: 'var(--wait)', label: 'Mixed', why: 'Call a little less from it for a few days' };
  if (tier === 'monitoring' || tier === 'needs_check') return { color: '#c9c9d3', label: 'Not checked yet', why: 'We do not know how phones show it' };
  if (tier === 'active' || tier === 'ready') return { color: 'var(--ok)', label: 'Good' };
  return { color: '#c9c9d3', label: 'No data yet' };
}
/** The visitor's own country when we have numbers there. */
function homeCountry(): string {
  const region = typeof navigator === 'undefined' ? '' : (navigator.language.split('-')[1] ?? '').toUpperCase();
  return COUNTRIES.some((c) => c.code === region) ? region : 'US';
}

export default function NumbersPage() {
  const [numbers, setNumbers] = useState<OwnedNumber[] | null>(null);
  const { limits } = useNav();
  const full = Boolean(numbers && numbers.length >= limits.numbers);
  const { data: month } = useInsights(30);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; value: string } | null>(null);
  const [releasing, setReleasing] = useState<string | null>(null);

  const [country, setCountry] = useState('US');
  const [facts, setFacts] = useState<Facts | null>(null);
  // Each country has its own price and rules: ask for them when the country changes.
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
  const nanp = country === 'US' || country === 'CA';
  const [areaCode, setAreaCode] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<AvailableNumber[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [confirmBuy, setConfirmBuy] = useState<string | null>(null);
  const [buying, setBuying] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/numbers/list', { credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { numbers: OwnedNumber[] };
      setNumbers(data.numbers ?? []);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { queueMicrotask(() => { setCountry(homeCountry()); void load(); }); }, [load]);

  const saveLabel = async () => {
    if (!editing) return;
    setBusyId(editing.id);
    try {
      const res = await fetch(`/api/numbers/${editing.id}/label`, {
        method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: editing.value }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setEditing(null);
      toast('Name saved.');
      await load();
    } catch {
      toast.error('We could not save the name. Try again.');
    } finally {
      setBusyId(null);
    }
  };

  const makeMain = async (n: OwnedNumber) => {
    setBusyId(n.id);
    try {
      const res = await fetch(`/api/numbers/${n.id}`, {
        method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDefault: true }),
      });
      if (!res.ok) throw new Error(String(res.status));
      toast(`${pretty(n.phone_number)} is now your main number.`);
      await load();
    } catch {
      toast.error('We could not change your main number. Try again.');
    } finally {
      setBusyId(null);
    }
  };

  const release = async (n: OwnedNumber) => {
    setBusyId(n.id);
    try {
      const res = await fetch(`/api/numbers/${n.id}`, { method: 'DELETE', credentials: 'same-origin' });
      if (!res.ok) throw new Error(String(res.status));
      setReleasing(null);
      toast(`${pretty(n.phone_number)} was given up. It can no longer make or receive calls.`);
      await load();
    } catch {
      toast.error('We could not give up this number. Try again.');
    } finally {
      setBusyId(null);
    }
  };

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searching) return;
    setSearching(true);
    setSearchError(null);
    setResults(null);
    setConfirmBuy(null);
    try {
      const res = await fetch('/api/numbers/search', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ country, areaCode: areaCode.trim() || undefined, type: 'local' }),
      });
      const data = (await res.json().catch(() => ({}))) as { numbers?: AvailableNumber[]; error?: string };
      if (res.status === 404) setSearchError('No numbers are free for that area code. Try a nearby one.');
      else if (!res.ok || !data.numbers) setSearchError('We could not search for numbers. Try again.');
      else setResults(data.numbers);
    } catch {
      setSearchError('We could not search for numbers. Check your connection.');
    } finally {
      setSearching(false);
    }
  };

  const buy = async (n: AvailableNumber) => {
    setBuying(n.phoneNumber);
    setSearchError(null);
    try {
      const res = await fetch('/api/numbers/purchase', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: n.phoneNumber, monthlyCost: n.monthlyCost, country, numberType: 'local' }),
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string; code?: string };
      if (!res.ok || !data.success) {
        setSearchError(
          data.code === 'NUMBER_UNAVAILABLE' ? 'That number was just taken. Pick another one.'
            : data.code === 'PURCHASE_UNAVAILABLE' ? 'Getting a number is not available right now. Try again later.'
              : data.error && res.status < 500 ? data.error
                : 'We could not get this number. Try again.',
        );
        return;
      }
      setResults((prev) => prev?.filter((r) => r.phoneNumber !== n.phoneNumber) ?? null);
      setConfirmBuy(null);
      toast(`${pretty(n.phoneNumber)} is yours. You can call from it now.`);
      await load();
    } catch {
      setSearchError('We could not get this number. Check your connection.');
    } finally {
      setBuying(null);
    }
  };

  const flagged = numbers?.find((n) => n.presentation_tier === 'flagged' || n.presentation_tier === 'blocked') ?? null;
  const here = homeCountry();

  return (
    <div className="fit" style={{ overflowY: 'auto' }}>
      <PageHeader title="Numbers" sub="" />
      {flagged && (
        <div className="strip bad bleed" role="status">
          <CircleAlert size={19} aria-hidden="true" />
          <span style={{ display: 'block' }}><b className="font-semibold">Some phones may show {pretty(flagged.phone_number)} as spam.</b> {flagged.health_insight ?? 'Call from your other numbers for a few days and let this one rest.'}</span>
        </div>
      )}
      {failed && !numbers && <div className="py-4"><LoadError retry={() => void load()} /></div>}

      <div className="block-head" style={{ padding: '22px 0 10px' }}><h2>Your numbers<span className="mute">{numbers && numbers.length > 1 ? 'The one closest to the lead is used for each call. ' : ''}A number rests after {numbers?.[0]?.stats.daily_cap ?? 100} calls in a day.</span></h2></div>
      {numbers && numbers.length === 0 ? (
        <div className="empty" style={{ padding: '32px 24px 40px' }}>
          <span className="empty-pic"><Hash size={26} aria-hidden="true" /></span>
          <h2>You do not have a number yet</h2><p>Get one below. People see it when you call, and can call you back on it.</p>
        </div>
      ) : (
        <div className="bleed overflow-x-auto shrink-0">
          <table className="q q-numbers">
            <thead><tr><th scope="col" style={{ width: '25%' }}>Number</th><th scope="col" style={{ width: '17%' }}>Where</th><th scope="col" style={{ width: '18%' }}>Calls today</th><th scope="col" style={{ width: '13%' }}>Health</th><th scope="col" style={{ width: '16%' }}>Last 30 days</th><th scope="col" style={{ width: '11%', textAlign: 'left' }}><span className="sr-only">More</span></th></tr></thead>
            <tbody>
              {!numbers && !failed && [0, 1].map((i) => <tr key={i} aria-hidden="true"><th><span className="skel" style={{ width: 160, height: 14 }} /></th><td><span className="skel" style={{ width: 90, height: 12 }} /></td><td><span className="skel" style={{ width: 120, height: 12 }} /></td><td /><td /><td /></tr>)}
              {numbers?.map((n) => {
                const info = phoneInfo(n.phone_number);
                const pct = Math.min(100, Math.round((n.stats.calls_today / Math.max(1, n.stats.daily_cap)) * 100));
                const hs = health(n);
                return (
                  <tr key={n.id}>
                    <th scope="row">
                      <div className="flex items-center gap-3.5">
                        <Flag code={info.country} width={30} />
                        <div className="min-w-0" style={{ lineHeight: 1.45 }}>
                          <PhoneNumber value={n.phone_number} copy className="no-flag big" />
                          {editing?.id === n.id ? (
                            <form className="flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); void saveLabel(); }}>
                              <input aria-label={`Name for ${pretty(n.phone_number)}`} autoFocus value={editing.value} maxLength={40} onChange={(e) => setEditing({ id: n.id, value: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape') setEditing(null); }} placeholder="Main line" className="field" style={{ width: 130, minHeight: 32 }} />
                              <button type="submit" className="btn btn-sm btn-primary" disabled={busyId === n.id}>Save</button>
                            </form>
                          ) : (
                            <div className="flex items-center gap-2 mute">{n.label?.trim() || <button type="button" className="link" onClick={() => setEditing({ id: n.id, value: '' })}>Add a name</button>}{n.is_default && numbers.length > 1 && <span className="tag tag-violet" style={{ height: 18, padding: '0 6px', fontSize: 11 }}>Main</span>}</div>
                          )}
                        </div>
                      </div>
                    </th>
                    <td><div style={{ lineHeight: 1.45 }}>{info.place}{info.country && info.place !== countryName(info.country) && <small className="mute block text-xs">{countryName(info.country)}</small>}</div></td>
                    <td><div className="flex flex-col gap-1.5"><span className="num">{n.stats.calls_today} <span className="mute">of {n.stats.daily_cap}</span></span><span className="meter" role="img" aria-label={`${n.stats.calls_today} of ${n.stats.daily_cap} calls`}><i style={{ width: `${pct}%`, background: pct >= 100 ? 'var(--wait)' : undefined }} /></span></div></td>
                    <td><div style={{ lineHeight: 1.45 }} title={n.health_insight ?? undefined}><span className="result"><i style={{ background: hs.color }} aria-hidden="true" />{hs.label}</span>{(hs.why || hs.label === 'Resting') && <small className="mute block pl-4 text-xs">{hs.why ?? 'Back tomorrow'}</small>}</div></td>
                    {releasing !== n.id && <td><div className="num" style={{ lineHeight: 1.45 }}>{(() => {
                      const m = month?.numbers.find((x) => x.key === n.phone_number);
                      if (!(n.stats.total_calls > 0)) return <span className="mute">No calls yet</span>;
                      return <>{n.stats.total_calls.toLocaleString()} calls, {n.stats.connect_rate ?? 0}% picked up<small className="mute block text-xs">{m ? `${formatDuration(m.talkSeconds)} of talking${m.meetings ? `, ${m.meetings} ${m.meetings === 1 ? 'meeting' : 'meetings'}` : ''}` : ''}</small></>;
                    })()}</div></td>}
                    <td colSpan={releasing === n.id ? 2 : undefined}>
                      {releasing === n.id ? (
                        <div className="giveup"><span>Give up this number? This cannot be undone.</span><button type="button" className="btn btn-sm btn-end" disabled={busyId === n.id} onClick={() => void release(n)}>{busyId === n.id ? 'Working…' : 'Give it up'}</button><button type="button" className="btn btn-sm" onClick={() => setReleasing(null)}>Keep it</button></div>
                      ) : (
                        <div className="flex items-center"><span className="flex-1" />
                          <Menu label={`More for ${pretty(n.phone_number)}`} triggerClass="btn btn-icon" trigger={<Ellipsis size={16} aria-hidden="true" />} width={190}>
                            <MenuItem className="mi" onClick={() => setEditing({ id: n.id, value: n.label ?? '' })}>Rename</MenuItem>
                            {!n.is_default && <MenuItem className="mi" onClick={() => void makeMain(n)}>Make it my main number</MenuItem>}
                            <MenuItem className="mi" onClick={() => setReleasing(n.id)}><span style={{ color: '#b3232b' }}>Give up this number</span></MenuItem>
                          </Menu>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <section style={{ padding: '30px 0 40px' }}>
        <div className="block-head"><h2>Get {numbers && numbers.length > 0 ? 'another' : 'a'} number<span className="mute">{full ? <>Your plan holds {limits.numbers} {limits.numbers === 1 ? 'number' : 'numbers'} and you have {numbers?.length}. <Link href="/v2/billing" className="link">See plans</Link></> : `Pick an area code your leads know. Numbers are part of your plan: you have ${numbers?.length ?? 0} of ${limits.numbers}.`}</span></h2></div>
        <form onSubmit={search} className="flex flex-wrap items-end gap-3 pb-5 pt-2">
          <div className="formrow">Country
            <Select label="Country" value={country} onChange={(v) => { setCountry(v); setResults(null); }} className="w-[240px] btn-40" options={[...COUNTRIES].sort((a, b) => Number(b.code === here) - Number(a.code === here)).map((c) => ({ value: c.code, label: c.name, icon: <Flag code={c.code} width={22} />, hint: dial(c.code) }))} />
          </div>
          {nanp && <label className="formrow">Area code<input inputMode="numeric" value={areaCode} onChange={(e) => setAreaCode(e.target.value.replace(/[^\d]/g, '').slice(0, 5))} placeholder="415" className="field num" style={{ width: 160, minHeight: 40 }} /></label>}
          <button type="submit" className={`btn btn-40 ${numbers && numbers.length === 0 ? 'btn-primary' : ''}`} disabled={searching || blocked}><Search size={15} aria-hidden="true" />{searching ? 'Searching…' : 'Show numbers'}</button>
        </form>
        {facts && (!facts.available || !facts.calls || !facts.texts || facts.needs.length > 0) && (
          <div className="cfacts" role="status">
            <div className="cfacts-row">
              <Flag code={country} width={22} />
              <b>{COUNTRIES.find((c) => c.code === country)?.name}</b>
              <span className="cfact" data-on={facts.calls}>{facts.calls ? <Check size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />}Calls</span>
              <span className="cfact" data-on={facts.texts}>{facts.texts ? <Check size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />}Texts{facts.texts ? '' : ' not on these numbers'}</span>
            </div>
            {!facts.available ? <p className="mute m-0">No numbers are free there right now.</p>
              : facts.needs.length > 0 && (
                <>
                  <p className="m-0"><b className="font-semibold">Numbers there need {facts.needs.length} {facts.needs.length === 1 ? 'thing' : 'things'} from you first.</b> <span className="mute">Handing them in from here opens soon. Until then you can call {COUNTRIES.find((c) => c.code === country)?.name} from the numbers you have.</span></p>
                  <ul className="cneeds">{facts.needs.map((n) => <li key={n.label}><FileText size={14} color="var(--mute)" aria-hidden="true" />{n.label}</li>)}</ul>
                </>
              )}
          </div>
        )}
        {searchError && <div role="alert" className="pb-3 text-[var(--bad)]">{searchError}</div>}
        {results && results.length > 0 && (
          <ul className="avail">
            {results.map((x) => (
              <li key={x.phoneNumber}>
                <Flag code={phoneInfo(x.phoneNumber).country} width={24} />
                <span className="min-w-0 flex-1" style={{ lineHeight: 1.4 }}><b className="num block font-semibold">{pretty(x.phoneNumber)}</b><small className="mute block truncate text-xs">{[x.city, x.state].filter(Boolean).join(', ') || phoneInfo(x.phoneNumber).place}</small></span>
                {confirmBuy === x.phoneNumber ? (
                  <><button type="button" className="btn btn-sm btn-primary" disabled={buying === x.phoneNumber} onClick={() => void buy(x)}>{buying === x.phoneNumber ? 'Getting it…' : 'Confirm'}</button><button type="button" className="btn btn-sm" onClick={() => setConfirmBuy(null)}>Cancel</button></>
                ) : <button type="button" className="btn btn-sm" onClick={() => setConfirmBuy(x.phoneNumber)}>Get this number</button>}
              </li>
            ))}
          </ul>
        )}
        <p className="m-0 mt-5 flex flex-wrap items-center gap-3"><MessageSquare size={18} color="var(--mute)" aria-hidden="true" />Want to text from your numbers? US carriers need your business registered first.<Link href="/v2/settings/texting" className="link">Register for texting</Link></p>
      </section>
    </div>
  );
}
