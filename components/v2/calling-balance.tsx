'use client';

import { useCallback, useEffect, useState } from 'react';
import { SetRow } from '@/components/v2/set';
import { Select } from '@/components/v2/controls';

interface Entry { id: string; kind: string; amount: number; note: string | null; at: string }
interface Wallet { ready: boolean; canAdd?: boolean; amounts?: number[]; balance: number; month: { usedMinutes: number; includedMinutes: number }; entries: Entry[] }

const usd = (n: number, digits = 2) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits });
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const place = (code: string | null) => { try { return code ? new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code : ''; } catch { return code ?? ''; } };
const what = (e: Entry) => (e.kind === 'top_up' ? 'Funds added' : e.kind === 'call' ? `Call${e.note ? ` to ${place(e.note)}` : ''}` : e.kind === 'text' ? 'Text' : e.kind === 'number' ? 'Phone number' : 'Adjustment');

/** The prepaid balance for calls the plan does not cover. Shown on Plan and billing. */
export function CallingBalance() {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [amount, setAmount] = useState('25');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/v2/wallet', { credentials: 'same-origin', cache: 'no-store' });
      if (res.ok) setWallet((await res.json()) as Wallet);
    } catch { /* the rest of the page still works */ }
  }, []);

  useEffect(() => {
    queueMicrotask(() => void load());
    // Back from paying: the balance changes when the payment is confirmed, a few seconds later.
    if (!new URLSearchParams(window.location.search).has('funds')) return;
    queueMicrotask(() => setNote({ ok: true, text: 'Thank you. Your balance updates as soon as the payment is confirmed.' }));
    window.history.replaceState(null, '', window.location.pathname);
    const timers = [3000, 8000, 20000].map((ms) => window.setTimeout(() => void load(), ms));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [load]);

  const add = async () => {
    setBusy(true); setNote(null);
    try {
      const res = await fetch('/api/v2/wallet/top-up', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amount: Number(amount) }) });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (res.ok && data.url) { window.location.assign(data.url); return; }
      setNote({ ok: false, text: data.error && res.status < 500 ? data.error : 'We could not start the payment. Try again.' });
    } catch { setNote({ ok: false, text: 'We could not start the payment. Check your connection and try again.' }); }
    setBusy(false);
  };

  if (!wallet?.ready) return null;
  const { usedMinutes, includedMinutes } = wallet.month;
  return (
    <div className="pt-7">
      <h2 className="h15">Calling balance</h2>
      {note && <div role={note.ok ? 'status' : 'alert'} className={`mt-2 ${note.ok ? 'mute' : 'text-[var(--bad)]'}`}>{note.text}</div>}
      <SetRow id="bal" title={usd(wallet.balance)} text="Pays for calls to countries outside the US and Canada, and for calls after your plan's minutes are used.">
        {wallet.canAdd && (
          <span className="flex items-center gap-2">
            <Select label="Amount to add" value={amount} onChange={setAmount} className="btn-40" options={(wallet.amounts ?? []).map((a) => ({ value: String(a), label: usd(a, 0) }))} />
            <button type="button" className="btn btn-40 btn-primary" disabled={busy} onClick={() => void add()}>{busy ? 'Opening…' : 'Add funds'}</button>
          </span>
        )}
      </SetRow>
      <SetRow id="mins" title="Calls to the US and Canada" text={`${usedMinutes.toLocaleString('en-US')} of ${includedMinutes.toLocaleString('en-US')} minutes used this month. They are part of your plan.`} />
      {wallet.entries.map((e) => (
        <div key={e.id} className="set-row" style={{ minHeight: 48, padding: '8px 0' }}>
          <span className="set-text">{what(e)}</span><span className="mute">{day(e.at)}</span>
          <b className="num font-semibold">{e.amount > 0 ? '+' : '−'}{usd(Math.abs(e.amount), Math.abs(e.amount) < 1 ? 4 : 2)}</b>
        </div>
      ))}
    </div>
  );
}
