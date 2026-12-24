'use client';

import { track } from '@/lib/analytics/client';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState } from 'react';
import { Drawer } from '@/components/v2/ui';

const SecureCheckout = dynamic(() => import('@/components/billing/secure-checkout').then((m) => m.SecureCheckout), {
  ssr: false,
  loading: () => <div className="px-2 py-10 text-center text-sm text-[#a1a1aa]">Loading secure payment…</div>,
});

export interface WalletEntry { id: string; kind: string; amount: number; note: string | null; at: string }
export interface Wallet { ready: boolean; canAdd?: boolean; amounts?: number[]; balance: number; month: { usedMinutes: number; includedMinutes: number }; entries: WalletEntry[] }

export const usd = (n: number, digits = 2) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits });
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const place = (code: string | null) => { try { return code ? new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code : ''; } catch { return code ?? ''; } };
const what = (e: WalletEntry) => (e.kind === 'top_up' ? 'Funds added' : e.kind === 'call' ? `Call${e.note ? ` to ${place(e.note)}` : ''}` : e.kind === 'text' ? 'Text' : e.kind === 'number' ? 'Phone number' : 'Adjustment');

/** The prepaid balance for calls the plan does not cover, and this month's included minutes. */
export function useWallet() {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/v2/wallet', { credentials: 'same-origin', cache: 'no-store' });
      if (res.ok) setWallet((await res.json()) as Wallet);
    } catch { /* the rest of the page still works */ }
  }, []);
  useEffect(() => { queueMicrotask(() => void load()); }, [load]);
  return { wallet, reload: load };
}

/** Every change to the balance, newest first. */
export function BalanceHistory({ entries }: { entries: WalletEntry[] }) {
  if (entries.length === 0) return <p className="mute m-0 mt-1">Funds you add and calls paid from your balance are listed here.</p>;
  return (
    <div>
      {entries.map((e) => (
        <div key={e.id} className="set-row" style={{ minHeight: 48, padding: '8px 0' }}>
          <span className="set-text">{what(e)}</span><span className="mute">{day(e.at)}</span>
          <b className="num font-semibold">{e.amount > 0 ? '+' : '−'}{usd(Math.abs(e.amount), Math.abs(e.amount) < 1 ? 4 : 2)}</b>
        </div>
      ))}
    </div>
  );
}

/** Pick an amount, then pay on the form inside the app. The balance changes when the payment is confirmed. */
export function AddFunds({ open, onClose, wallet, sandbox, onPaid }: { open: boolean; onClose: () => void; wallet: Wallet; sandbox: boolean; onPaid: () => void }) {
  const amounts = wallet.amounts ?? [];
  const [amount, setAmount] = useState(25);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [session, setSession] = useState<string | null>(null);
  const close = () => { setSession(null); setError(''); onClose(); };

  const start = async () => {
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/v2/wallet/top-up', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ amount }) });
      const data = (await res.json().catch(() => ({}))) as { sessionId?: string; error?: string };
      if (res.ok && data.sessionId) { track('top_up_started', { value: amount, currency: 'USD' }); setSession(data.sessionId); }
      else setError(data.error && res.status < 500 ? data.error : 'We could not start the payment. You have not been charged. Try again.');
    } catch { setError('We could not start the payment. Check your connection and try again.'); }
    setBusy(false);
  };

  return (
    <Drawer open={open} onClose={close} title="Add funds" sub={`Your balance is ${usd(wallet.balance)}.`}>
      {!session ? (
        <>
          <p className="mute m-0">Your balance pays for calls to countries outside the US and Canada, and for calls after your plan&apos;s minutes are used. It does not expire.</p>
          <fieldset className="amounts">
            <legend className="sr-only">Amount to add</legend>
            {amounts.map((a) => (
              <label key={a} data-on={amount === a}><input type="radio" name="amount" checked={amount === a} onChange={() => setAmount(a)} /><b className="num">{usd(a, 0)}</b></label>
            ))}
          </fieldset>
          {error && <p role="alert" className="m-0 mt-3" style={{ color: 'var(--bad)' }}>{error}</p>}
          <button type="button" className="btn btn-lg btn-primary mt-5 w-full" style={{ minHeight: 48 }} disabled={busy} onClick={() => void start()}>{busy ? 'Preparing…' : `Continue to pay ${usd(amount, 0)}`}</button>
          <p className="mute m-0 mt-2 text-center text-xs">You are charged only after you confirm on the payment form.</p>
        </>
      ) : (
        <>
          <div className="sum"><span>Calling balance</span><b className="num">{usd(amount)}</b></div>
          <div className="mt-4 rounded-xl p-4" style={{ background: '#111114', color: '#ededef' }}>
            <SecureCheckout configurationId={session} sandbox={sandbox} returnUrl={`${window.location.origin}/v2/billing?funds=1`} onComplete={() => { close(); onPaid(); }} />
          </div>
          <button type="button" className="btn mt-4" onClick={() => setSession(null)}>Change the amount</button>
        </>
      )}
    </Drawer>
  );
}
