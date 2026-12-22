'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Card, EmptyState, LoadError, PageHeader } from '@/components/v2/ui';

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
  { code: 'US', name: 'United States' },
  { code: 'CA', name: 'Canada' },
  { code: 'GB', name: 'United Kingdom' },
];

function pretty(phone: string): string {
  const m = phone.match(/^\+1(\d{3})(\d{3})(\d{4})$/);
  return m ? `+1 (${m[1]}) ${m[2]}-${m[3]}` : phone;
}
function money(n: number | null | undefined): string {
  return typeof n === 'number' ? `$${n.toFixed(2)}` : '';
}
function healthStyle(tier: string | null | undefined): { color: string; bg: string } {
  if (tier === 'active' || tier === 'ready') return { color: 'var(--ok)', bg: 'var(--ok-soft)' };
  if (tier === 'monitoring' || tier === 'needs_check' || tier === 'watch') return { color: 'var(--wait)', bg: '#fbf0dc' };
  if (tier === 'flagged' || tier === 'blocked') return { color: 'var(--bad)', bg: '#fbe9e6' };
  return { color: 'var(--mute)', bg: 'var(--bg)' };
}

export default function NumbersPage() {
  const [numbers, setNumbers] = useState<OwnedNumber[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; value: string } | null>(null);
  const [releasing, setReleasing] = useState<string | null>(null);

  const [country, setCountry] = useState('US');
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
  useEffect(() => { queueMicrotask(() => void load()); }, [load]);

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
      setNotice({ ok: true, text: 'Name saved.' });
      await load();
    } catch {
      setNotice({ ok: false, text: 'We could not save the name. Try again.' });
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
      setNotice({ ok: true, text: `${pretty(n.phone_number)} is now your main number.` });
      await load();
    } catch {
      setNotice({ ok: false, text: 'We could not change your main number. Try again.' });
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
      setNotice({ ok: true, text: `${pretty(n.phone_number)} was given up. It can no longer make or receive calls.` });
      await load();
    } catch {
      setNotice({ ok: false, text: 'We could not give up this number. Try again.' });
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
                : 'We could not get this number. You were not charged. Try again.',
        );
        return;
      }
      setResults((prev) => prev?.filter((r) => r.phoneNumber !== n.phoneNumber) ?? null);
      setConfirmBuy(null);
      setNotice({ ok: true, text: `${pretty(n.phoneNumber)} is yours. You can call from it now.` });
      await load();
    } catch {
      setSearchError('We could not get this number. Check your connection.');
    } finally {
      setBuying(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Numbers" sub="The phone numbers you call from and receive calls on." />

      {notice && (
        <div role={notice.ok ? 'status' : 'alert'} className="card px-5 py-3 text-sm" style={{ color: notice.ok ? 'var(--ok)' : 'var(--bad)' }}>
          {notice.text}
        </div>
      )}
      {failed && !numbers && <LoadError retry={() => void load()} />}

      <Card className="overflow-x-auto">
        {!numbers && !failed && <div className="px-5 py-10 text-center text-sm text-[var(--mute)]">Loading your numbers…</div>}
        {numbers && numbers.length === 0 && (
          <EmptyState title="You do not have a number yet" text="Get one below. People see it when you call, and can call you back on it." />
        )}
        {numbers && numbers.length > 0 && (
          <table>
            <thead><tr><th>Number</th><th>Calls today</th><th>Reputation</th><th>Last 30 days</th><th>Forwards to</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {numbers.map((n) => {
                const pct = Math.min(100, Math.round((n.stats.calls_today / Math.max(1, n.stats.daily_cap)) * 100));
                const hs = healthStyle(n.presentation_tier);
                const isEditing = editing?.id === n.id;
                return (
                  <tr key={n.id}>
                    <td>
                      <div className="num whitespace-nowrap font-semibold">{pretty(n.phone_number)}</div>
                      {isEditing ? (
                        <form className="mt-1.5 flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); void saveLabel(); }}>
                          <label htmlFor={`label-${n.id}`} className="sr-only">Name for {pretty(n.phone_number)}</label>
                          <input
                            id={`label-${n.id}`}
                            value={editing.value}
                            maxLength={40}
                            onChange={(e) => setEditing({ id: n.id, value: e.target.value })}
                            placeholder="For example: Main line"
                            className="min-h-11 w-44 rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
                          />
                          <button type="submit" className="btn btn-primary" disabled={busyId === n.id}>Save</button>
                          <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>
                        </form>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--mute)]">
                          <span>{n.label?.trim() || 'No name'}</span>
                          {n.is_default && <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)]">Main number</span>}
                          <button type="button" className="min-h-11 px-1 text-[13px] font-semibold text-[var(--accent)]" onClick={() => setEditing({ id: n.id, value: n.label ?? '' })}>Rename</button>
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="flex items-center gap-3">
                        <span aria-hidden="true" className="h-2 w-24 overflow-hidden rounded-full bg-[var(--line)]">
                          <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: pct >= 90 ? 'var(--bad)' : pct >= 70 ? 'var(--wait)' : 'var(--ok)' }} />
                        </span>
                        <span className="num whitespace-nowrap text-[13px]">{n.stats.calls_today} of {n.stats.daily_cap}</span>
                      </div>
                    </td>
                    <td>
                      <span className="rounded-full px-2.5 py-1 text-[12px] font-semibold" style={{ color: hs.color, background: hs.bg }} title={n.health_insight ?? undefined}>
                        {n.presentation_label?.trim() || 'Not checked yet'}
                      </span>
                    </td>
                    <td className="text-[13px]">
                      <span className="num">{n.stats.total_calls}</span> calls · <span className="num">{n.stats.connect_rate}%</span> connected
                    </td>
                    <td className="num text-[13px]">{n.settings?.inbound_forward_number ? pretty(n.settings.inbound_forward_number) : <span className="text-[var(--mute)]">Your Settings choice</span>}</td>
                    <td className="text-right">
                      {releasing === n.id ? (
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <span className="text-[13px]">Give up this number? This cannot be undone.</span>
                          <button type="button" className="btn" style={{ background: 'var(--bad)', borderColor: 'var(--bad)', color: '#fff' }} disabled={busyId === n.id} onClick={() => void release(n)}>
                            {busyId === n.id ? 'Working…' : 'Yes, give it up'}
                          </button>
                          <button type="button" className="btn" onClick={() => setReleasing(null)}>Keep it</button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {!n.is_default && <button type="button" className="btn whitespace-nowrap" disabled={busyId === n.id} onClick={() => void makeMain(n)}>Make main</button>}
                          <button type="button" className="btn whitespace-nowrap" onClick={() => setReleasing(n.id)}>Give up</button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      <div className="text-sm text-[var(--mute)]">
        To text from these numbers, your business must be registered with the carriers. <Link href="/v2/settings/texting" className="font-semibold text-[var(--accent)]">Open texting registration</Link>
      </div>

      <Card className="px-6 py-5" delay={0.05}>
        <h2 className="m-0 text-base font-semibold">Get a number</h2>
        <p className="m-0 mt-1 text-sm text-[var(--mute)]">
          Pick an area code your customers know. You are charged only when you confirm a number.
        </p>
        <form onSubmit={search} className="mt-4 flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="num-country" className="block text-[13px] font-semibold">Country</label>
            <select id="num-country" value={country} onChange={(e) => setCountry(e.target.value)} className="mt-1.5 min-h-11 rounded-lg border border-[var(--line)] bg-white px-3 text-sm">
              {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="num-area" className="block text-[13px] font-semibold">Area code</label>
            <input
              id="num-area"
              inputMode="numeric"
              value={areaCode}
              onChange={(e) => setAreaCode(e.target.value.replace(/[^\d]/g, '').slice(0, 5))}
              placeholder="For example: 415"
              className="num mt-1.5 min-h-11 w-44 rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={searching}>{searching ? 'Searching…' : 'Show numbers'}</button>
        </form>
        {searchError && <div role="alert" className="mt-3 text-sm text-[var(--bad)]">{searchError}</div>}
        {results && results.length > 0 && (
          <ul className="m-0 mt-4 grid list-none gap-2 p-0 sm:grid-cols-2">
            {results.map((r) => (
              <li key={r.phoneNumber} className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--line)] px-4 py-3">
                <span className="min-w-0 flex-1 basis-40">
                  <span className="num block font-semibold">{pretty(r.phoneNumber)}</span>
                  <span className="block text-[13px] text-[var(--mute)]">{[r.city, r.state].filter(Boolean).join(', ') || 'Local number'} · {money(r.monthlyCost)} a month</span>
                </span>
                {confirmBuy === r.phoneNumber ? (
                  <span className="flex flex-wrap items-center gap-2">
                    <button type="button" className="btn btn-primary" disabled={buying === r.phoneNumber} onClick={() => void buy(r)}>
                      {buying === r.phoneNumber ? 'Getting it…' : `Confirm, ${money(r.monthlyCost)} a month`}
                    </button>
                    <button type="button" className="btn" onClick={() => setConfirmBuy(null)}>Cancel</button>
                  </span>
                ) : (
                  <button type="button" className="btn" onClick={() => setConfirmBuy(r.phoneNumber)}>Get this number</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
