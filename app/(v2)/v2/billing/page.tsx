'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Card, LoadError, PageHeader } from '@/components/v2/ui';
import { BILLING_CATALOG, purchaseTotal, type BillingCycle, type BillingPlan } from '@/lib/billing/catalog';

const SecureCheckout = dynamic(() => import('@/components/billing/secure-checkout').then((m) => m.SecureCheckout), {
  ssr: false,
  loading: () => <div className="px-2 py-10 text-center text-sm text-[#a1a1aa]">Loading secure payment…</div>,
});

interface Status {
  status: string;
  plan: string;
  billingCycle: BillingCycle;
  seats: number;
  active: boolean;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  canManage: boolean;
  checkoutAvailable: boolean;
  billingEnabled?: boolean;
  accessGrandfathered?: boolean;
  sandbox?: boolean;
}
interface Payment { id: string; date: string | null; amount: number | null; currency: string | null; status: string | null; paymentMethod: string | null }
type Msg = { ok: boolean; text: string } | null;

const PLANS = Object.keys(BILLING_CATALOG) as BillingPlan[];

function longDate(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' }) : '';
}
function money(amount: number | null, currency: string | null): string {
  if (typeof amount !== 'number') return '';
  try { return new Intl.NumberFormat([], { style: 'currency', currency: (currency || 'usd').toUpperCase() }).format(amount); } catch { return `$${amount.toFixed(2)}`; }
}

export default function BillingPage() {
  const [data, setData] = useState<Status | null>(null);
  const [failed, setFailed] = useState(false);
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [seats, setSeats] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [checkout, setCheckout] = useState<{ plan: BillingPlan; sessionId: string; intentId: string } | null>(null);
  const [waiting, setWaiting] = useState<string | null>(null);
  const checkoutRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/subscription/status', { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      setData((await res.json()) as Status);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { queueMicrotask(() => void load()); }, [load]);

  const paid = Boolean(data?.active && data.canManage);
  useEffect(() => {
    if (!paid) return;
    let alive = true;
    void fetch('/api/billing/history', { credentials: 'same-origin', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { entries?: Payment[] } | null) => { if (alive) setPayments(j?.entries ?? []); })
      .catch(() => { if (alive) setPayments([]); });
    return () => { alive = false; };
  }, [paid]);

  // After payment, the subscription is confirmed by the payment service a moment later.
  useEffect(() => {
    if (!waiting) return undefined;
    let alive = true;
    let attempt = 0;
    let timer = 0;
    const poll = async () => {
      attempt += 1;
      try {
        const res = await fetch(`/api/subscription/status?intent=${encodeURIComponent(waiting)}`, { credentials: 'same-origin', cache: 'no-store' });
        const j = (await res.json()) as Status & { checkoutConfirmed?: boolean };
        if (!alive) return;
        if (res.ok && j.active && j.checkoutConfirmed) {
          setData(j);
          setWaiting(null);
          setMsg({ ok: true, text: 'Your subscription is active.' });
          return;
        }
      } catch { /* try again */ }
      if (!alive) return;
      if (attempt >= 20) {
        setWaiting(null);
        setMsg({ ok: false, text: 'Your payment went through, but we have not confirmed the subscription yet. Refresh this page in a minute. You will not be charged twice.' });
        return;
      }
      timer = window.setTimeout(() => void poll(), 3000);
    };
    void poll();
    return () => { alive = false; window.clearTimeout(timer); };
  }, [waiting]);

  const choose = async (plan: BillingPlan) => {
    if (!data || busy) return;
    setMsg(null);
    if (!data.checkoutAvailable) {
      setMsg({ ok: false, text: 'Buying a plan is not switched on yet. You have not been charged.' });
      return;
    }
    setBusy(plan);
    try {
      const res = await fetch('/api/billing/whop-checkout', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan, cycle, seats }),
      });
      const j = (await res.json().catch(() => ({}))) as { sessionId?: string; intentId?: string };
      if (!res.ok || !j.sessionId || !j.intentId) throw new Error(String(res.status));
      setCheckout({ plan, sessionId: j.sessionId, intentId: j.intentId });
      window.setTimeout(() => checkoutRef.current?.scrollIntoView({ block: 'start' }), 50);
    } catch {
      setMsg({ ok: false, text: 'We could not start the payment. You have not been charged. Try again.' });
    } finally {
      setBusy(null);
    }
  };

  const manage = async (action: 'cancel' | 'keep') => {
    if (busy) return;
    setBusy(action);
    setMsg(null);
    try {
      const res = await fetch('/api/billing/subscription', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error(String(res.status));
      await load();
      setConfirmCancel(false);
      setMsg({ ok: true, text: action === 'cancel' ? 'Renewal is off. You keep your plan until the end of the period you paid for.' : 'Renewal is back on. Your plan continues.' });
    } catch {
      setMsg({ ok: false, text: 'We could not change your subscription. Nothing was changed. Try again.' });
    } finally {
      setBusy(null);
    }
  };

  const openPayments = async () => {
    if (busy) return;
    setBusy('portal');
    setMsg(null);
    try {
      const res = await fetch('/api/billing/portal', { method: 'POST', credentials: 'same-origin' });
      const j = (await res.json().catch(() => ({}))) as { url?: string };
      if (!res.ok || !j.url) throw new Error(String(res.status));
      window.location.assign(j.url);
    } catch {
      setMsg({ ok: false, text: 'We could not open your payment details. Try again.' });
      setBusy(null);
    }
  };

  const planInfo = data && paid && data.plan in BILLING_CATALOG ? BILLING_CATALOG[data.plan as BillingPlan] : null;
  const free = Boolean(data && !paid && (data.accessGrandfathered || data.billingEnabled === false));

  return (
    <div className="flex max-w-5xl flex-col gap-6">
      <PageHeader title="Plan and billing" sub="What you are on, what it costs, and your payments." />
      {failed && !data && <LoadError retry={() => void load()} />}
      {msg && <div role={msg.ok ? 'status' : 'alert'} className="card px-5 py-3 text-sm" style={{ color: msg.ok ? 'var(--ok)' : 'var(--bad)' }}>{msg.text}</div>}
      {waiting && <div role="status" className="card px-5 py-3 text-sm">Confirming your subscription. This takes a few seconds…</div>}

      {data && (
        <Card className="px-6 py-5">
          <div className="text-[13px] font-semibold uppercase tracking-wider text-[var(--mute)]">Your plan</div>
          {paid && planInfo ? (
            <>
              <div className="mt-1 flex flex-wrap items-baseline gap-3">
                <h2 className="m-0 text-2xl font-bold">{planInfo.name}</h2>
                <span className="rounded-full px-2.5 py-1 text-[12px] font-semibold" style={data.cancelAtPeriodEnd ? { color: 'var(--wait)', background: '#fbf0dc' } : { color: 'var(--ok)', background: 'var(--ok-soft)' }}>
                  {data.cancelAtPeriodEnd ? 'Ends soon' : 'Active'}
                </span>
              </div>
              <p className="m-0 mt-1 text-sm text-[var(--mute)]">
                {data.seats} {data.seats === 1 ? 'seat' : 'seats'}, billed {data.billingCycle === 'annual' ? 'once a year' : 'every month'}.
                {data.currentPeriodEnd ? ` ${data.cancelAtPeriodEnd ? 'Your plan ends on' : 'Renews on'} ${longDate(data.currentPeriodEnd)}.` : ''}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button type="button" className="btn" disabled={busy !== null} onClick={() => void openPayments()}>{busy === 'portal' ? 'Opening…' : 'Payment details'}</button>
                {data.cancelAtPeriodEnd ? (
                  <button type="button" className="btn btn-primary" disabled={busy !== null} onClick={() => void manage('keep')}>{busy === 'keep' ? 'Working…' : 'Keep my plan'}</button>
                ) : confirmCancel ? (
                  <>
                    <span className="text-sm">Turn off renewal? You keep the plan until {longDate(data.currentPeriodEnd) || 'the end of this period'}.</span>
                    <button type="button" className="btn" style={{ background: 'var(--bad)', borderColor: 'var(--bad)', color: '#fff' }} disabled={busy !== null} onClick={() => void manage('cancel')}>{busy === 'cancel' ? 'Working…' : 'Yes, turn it off'}</button>
                    <button type="button" className="btn" onClick={() => setConfirmCancel(false)}>Keep it on</button>
                  </>
                ) : (
                  <button type="button" className="btn" onClick={() => setConfirmCancel(true)}>Turn off renewal</button>
                )}
              </div>
              <p className="m-0 mt-3 text-[13px] text-[var(--mute)]">To change plan or seats, contact support so you are not billed twice.</p>
            </>
          ) : (
            <>
              <h2 className="m-0 mt-1 text-2xl font-bold">{free ? 'Early access, free' : 'No plan yet'}</h2>
              <p className="m-0 mt-1 text-sm leading-relaxed text-[var(--mute)]">
                {free
                  ? 'Your account can use everything at no charge for now. You are not subscribed and no card is on file. Choose a plan below whenever you want to subscribe.'
                  : 'You are not subscribed. Choose a plan below to keep calling.'}
              </p>
            </>
          )}
        </Card>
      )}

      {data && !paid && (
        <Card className="px-6 py-5" delay={0.05}>
          <div className="flex flex-wrap items-center gap-4">
            <h2 className="m-0 flex-1 basis-40 text-base font-semibold">Choose a plan</h2>
            <div role="group" aria-label="Billing period" className="inline-flex gap-0.5 rounded-lg bg-[var(--bg)] p-1">
              {(['monthly', 'annual'] as BillingCycle[]).map((c) => (
                <button key={c} type="button" aria-pressed={cycle === c} onClick={() => { setCycle(c); setCheckout(null); }} className={`min-h-10 rounded-md px-3.5 text-sm ${cycle === c ? 'bg-white font-semibold shadow-sm' : 'font-medium text-[var(--mute)]'}`}>
                  {c === 'monthly' ? 'Pay monthly' : 'Pay yearly'}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="bill-seats" className="text-[13px] font-semibold">Seats</label>
              <input
                id="bill-seats"
                type="number"
                min={1}
                max={500}
                value={seats}
                onChange={(e) => { setSeats(Math.min(500, Math.max(1, Math.round(Number(e.target.value) || 1)))); setCheckout(null); }}
                className="num min-h-11 w-20 rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
              />
            </div>
          </div>
          <ul className="m-0 mt-4 grid list-none gap-4 p-0 md:grid-cols-3">
            {PLANS.map((key) => {
              const p = BILLING_CATALOG[key];
              const total = purchaseTotal(key, cycle, seats);
              return (
                <li key={key} className="flex flex-col rounded-xl border border-[var(--line)] p-5">
                  <h3 className="m-0 text-lg font-bold">{p.name}</h3>
                  <p className="m-0 mt-1 flex-1 text-[13px] leading-relaxed text-[var(--mute)]">{p.description}</p>
                  <div className="mt-4 flex items-baseline gap-1.5">
                    <span className="num text-3xl font-bold">${cycle === 'annual' ? p.annual : p.monthly}</span>
                    <span className="text-[13px] text-[var(--mute)]">per seat each month</span>
                  </div>
                  <div className="num mt-1 text-[13px] text-[var(--mute)]">
                    You pay ${total.toLocaleString()} {cycle === 'annual' ? 'today for one year' : 'each month'} for {seats} {seats === 1 ? 'seat' : 'seats'}.
                  </div>
                  <button type="button" className="btn btn-primary mt-4" disabled={busy !== null || waiting !== null} onClick={() => void choose(key)}>
                    {busy === key ? 'Preparing…' : `Choose ${p.name}`}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="m-0 mt-3 text-[13px] text-[var(--mute)]">Phone numbers are $1.20 a month each, on top of your plan. You are charged only after you confirm on the payment form.</p>
        </Card>
      )}

      {checkout && data && (
        <div ref={checkoutRef}>
          <Card className="px-6 py-5">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="m-0 flex-1 text-base font-semibold">
                Pay for {BILLING_CATALOG[checkout.plan].name}: ${purchaseTotal(checkout.plan, cycle, seats).toLocaleString()} {cycle === 'annual' ? 'for one year' : 'a month'}
              </h2>
              <button type="button" className="btn" onClick={() => setCheckout(null)}>Cancel</button>
            </div>
            <div className="mt-4 rounded-xl p-4" style={{ background: '#111114', color: '#ededef' }}>
              <SecureCheckout
                configurationId={checkout.sessionId}
                sandbox={Boolean(data.sandbox)}
                returnUrl={`${window.location.origin}/checkout/complete?intent=${checkout.intentId}`}
                onComplete={() => { setWaiting(checkout.intentId); setCheckout(null); }}
              />
            </div>
          </Card>
        </div>
      )}

      {paid && (
        <Card className="overflow-x-auto" delay={0.1}>
          <div className="px-5 pt-4 text-base font-semibold">Payments</div>
          {payments === null ? (
            <div className="px-5 py-6 text-sm text-[var(--mute)]">Loading payments…</div>
          ) : payments.length === 0 ? (
            <div className="px-5 py-6 text-sm text-[var(--mute)]">No payments to show yet.</div>
          ) : (
            <table className="mt-2">
              <thead><tr><th>Date</th><th>Amount</th><th>Status</th><th>Paid with</th></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td>{longDate(p.date)}</td>
                    <td className="num font-semibold">{money(p.amount, p.currency)}</td>
                    <td>{p.status ? p.status.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : ''}</td>
                    <td>{p.paymentMethod ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}
    </div>
  );
}
