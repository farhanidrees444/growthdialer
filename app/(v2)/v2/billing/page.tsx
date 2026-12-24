'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, Minus, Plus } from 'lucide-react';
import { LoadError, PageHeader, Tabs } from '@/components/v2/ui';
import { SetRow } from '@/components/v2/set';
import { CallingBalance } from '@/components/v2/calling-balance';
import { BILLING_CATALOG, purchaseTotal, type BillingCycle, type BillingPlan } from '@/lib/billing/catalog';
import { FEATURES, LIMITS } from '@/lib/v2/plan';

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
  /** A payment that was started and not finished. Only this exact choice can be paid until it is done. */
  pendingCheckout?: { plan: BillingPlan; cycle: BillingCycle; seats: number } | null;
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
  const [cycle, setCycle] = useState<BillingCycle>('annual');
  const [seats, setSeats] = useState(1);
  const [plan, setPlan] = useState<BillingPlan>('growth' in BILLING_CATALOG ? 'growth' as BillingPlan : PLANS[0]);
  const [numbers, setNumbers] = useState<number | null>(null);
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
      const loaded = (await res.json()) as Status;
      setData(loaded);
      // Carry on with the payment that was started, so it does not block a new one.
      const started = loaded.pendingCheckout;
      if (started && started.plan in BILLING_CATALOG) { setPlan(started.plan); setCycle(started.cycle); setSeats(started.seats); }
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { queueMicrotask(() => void load()); }, [load]);

  useEffect(() => {
    let alive = true;
    void fetch('/api/numbers/list', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { numbers?: Array<{ status?: string }> } | null) => { if (alive && d?.numbers) setNumbers(d.numbers.filter((n) => !n.status || n.status === 'active').length); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const paid = Boolean(data?.active && data.canManage);
  const started = data?.pendingCheckout && data.pendingCheckout.plan in BILLING_CATALOG ? data.pendingCheckout : null;
  const sameAsStarted = Boolean(started && started.plan === plan && started.cycle === cycle && started.seats === seats);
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
      if (res.status === 409) { setMsg({ ok: false, text: 'You started a payment for a different choice earlier. Go back to that choice to finish it, or ask us to clear it. You have not been charged.' }); return; }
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

  const changeSeats = (n: number) => { setSeats(Math.min(500, Math.max(1, Math.round(n || 1)))); setCheckout(null); };
  const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  const total = purchaseTotal(plan, cycle, seats);
  const paymentList = (
    <div>
      <h2 className="h15">Payments</h2>
      {!paid || (payments && payments.length === 0) ? <p className="mute m-0 mt-1">Your payments are listed here after the first one.</p>
        : payments === null ? <span className="skel mt-3 block" style={{ height: 60 }} />
        : payments.map((p) => (
            <div key={p.id} className="set-row" style={{ minHeight: 48, padding: '8px 0' }}><span className="set-text">{longDate(p.date)}</span><span className="mute">{[p.status ? p.status.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : '', p.paymentMethod].filter(Boolean).join(', ')}</span><b className="num font-semibold">{money(p.amount, p.currency)}</b></div>
          ))}
    </div>
  );
  const numbersRow = <SetRow id="nums" title="Phone numbers" text={numbers === null ? `${BILLING_CATALOG[plan].name} holds ${LIMITS[plan].numbers}.` : `You have ${numbers}. ${BILLING_CATALOG[plan].name} holds ${LIMITS[plan].numbers}${numbers > LIMITS[plan].numbers ? ', so you keep yours but cannot add more' : ''}.`}><Link href="/v2/numbers" className="btn btn-40 no-underline">Manage numbers</Link></SetRow>;

  return (
    <div className="fit" style={{ overflowY: 'auto' }}>
      <PageHeader title="Plan and billing" sub="" />
      {failed && !data && <div className="py-4"><LoadError retry={() => void load()} /></div>}
      {msg && <div role={msg.ok ? 'status' : 'alert'} className={`strip bleed ${msg.ok ? '' : 'bad'}`}>{msg.text}</div>}
      {waiting && <div role="status" className="strip bleed">Confirming your subscription. This takes a few seconds…</div>}
      {!data && !failed && <div className="flex flex-col gap-5 py-6"><span className="skel" style={{ height: 40 }} /><span className="skel" style={{ height: 180 }} /><span className="skel" style={{ height: 160 }} /></div>}

      {data && paid && planInfo && (
        <>
          <div className="plan-now bleed">
            <div className="grow">
              <h2 className="h22">{planInfo.name} <span className={`tag ${data.cancelAtPeriodEnd ? 'tag-amber' : 'tag-green'}`} style={{ verticalAlign: 'middle', marginLeft: 6 }}>{data.cancelAtPeriodEnd ? 'Ends soon' : 'Active'}</span></h2>
              <p className="mute m-0 mt-1">{data.seats} {data.seats === 1 ? 'seat' : 'seats'}, billed {data.billingCycle === 'annual' ? 'once a year' : 'every month'}.{data.currentPeriodEnd ? ` ${data.cancelAtPeriodEnd ? 'Your plan ends on' : 'Renews on'} ${longDate(data.currentPeriodEnd)}.` : ''}</p>
            </div>
            {confirmCancel && !data.cancelAtPeriodEnd ? (
              <><span>Turn off renewal? You keep the plan until {longDate(data.currentPeriodEnd) || 'the end of this period'}.</span><button type="button" className="btn btn-40 btn-end" disabled={busy !== null} onClick={() => void manage('cancel')}>{busy === 'cancel' ? 'Working…' : 'Turn it off'}</button><button type="button" className="btn btn-40" onClick={() => setConfirmCancel(false)}>Keep it on</button></>
            ) : (
              <><button type="button" className="btn btn-40" disabled={busy !== null} onClick={() => void openPayments()}>{busy === 'portal' ? 'Opening…' : 'Payment details'}</button>{data.cancelAtPeriodEnd ? <button type="button" className="btn btn-40 btn-primary" disabled={busy !== null} onClick={() => void manage('keep')}>{busy === 'keep' ? 'Working…' : 'Keep my plan'}</button> : <button type="button" className="btn btn-40" onClick={() => setConfirmCancel(true)}>Turn off renewal</button>}</>
            )}
          </div>
          <div style={{ maxWidth: 860, paddingBottom: 32 }}>
            <SetRow id="change" title="Plan and seats" text="To change your plan or seats, contact support so you are not billed twice." />
            {numbersRow}
            <CallingBalance />
            <div className="pt-7">{paymentList}</div>
          </div>
        </>
      )}

      {data && !paid && (
        <>
          <div className="plan-now bleed">
            <div className="grow"><h2 className="h15">{free ? 'You are on the free trial' : 'You do not have a plan yet'}</h2><p className="mute m-0">{free ? 'Everything but the AI Receptionist is open, and no card is on file. Choose a plan when you are ready.' : 'Choose a plan to keep calling.'}</p></div>
            <Tabs label="How often you pay" value={cycle} onChange={(v) => { setCycle(v); setCheckout(null); }} options={[{ value: 'monthly', label: 'Monthly' }, { value: 'annual', label: 'Yearly, save 20%' }]} />
          </div>
          <fieldset className="plans bleed">
            <legend className="sr-only">Plan</legend>
            {PLANS.map((key) => {
              const p = BILLING_CATALOG[key];
              return (
                <label key={key} data-on={plan === key}>
                  <span className="name"><input type="radio" name="plan" checked={plan === key} onChange={() => { setPlan(key); setCheckout(null); }} />{p.name}</span>
                  <span className="price"><b className="num">${cycle === 'annual' ? p.annual : p.monthly}</b><span className="mute">per seat each month</span></span>
                  <span className="about">{p.description}</span>
                  <ul className="plan-list">{FEATURES[key].map((f) => <li key={f}><Check size={15} aria-hidden="true" />{f}</li>)}</ul>
                  <small className="mute">{cycle === 'annual' ? `$${p.monthly} if you pay monthly` : `$${p.annual} if you pay for a year`}</small>
                </label>
              );
            })}
          </fieldset>
          <div className="with-aside bleed">
            <section>
              <div style={{ marginTop: -14 }}>
                <SetRow id="seats" title="Seats" text="One for each person who makes calls.">
                  <div className="flex items-center gap-1">
                    <button type="button" className="btn btn-40 w-10 !px-0" aria-label="One seat less" disabled={seats <= 1} onClick={() => changeSeats(seats - 1)}><Minus size={15} aria-hidden="true" /></button>
                    <input aria-labelledby="seats-label" inputMode="numeric" value={seats} onChange={(e) => changeSeats(Number(e.target.value.replace(/\D/g, '')))} className="num seats" />
                    <button type="button" className="btn btn-40 w-10 !px-0" aria-label="One seat more" onClick={() => changeSeats(seats + 1)}><Plus size={15} aria-hidden="true" /></button>
                  </div>
                </SetRow>
                {numbersRow}
              </div>
              <CallingBalance />
              <div className="pt-7">{paymentList}</div>
            </section>
            <aside style={{ gap: 4 }}>
              <h2 className="h15 mb-2">Your total</h2>
              <div className="sum"><span>{BILLING_CATALOG[plan].name}, {seats} {seats === 1 ? 'seat' : 'seats'} {cycle === 'annual' ? 'for a year' : 'each month'}</span><b className="num">{usd(total)}</b></div>
              <div className="sum line"><span>That works out to</span><b className="num">{usd(cycle === 'annual' ? total / 12 : total)} a month</b></div>
              {started && !sameAsStarted && <p role="status" className="m-0 mt-4" style={{ color: 'var(--wait)' }}>You started paying for {BILLING_CATALOG[started.plan].name}, {started.seats} {started.seats === 1 ? 'seat' : 'seats'}, {started.cycle === 'annual' ? 'yearly' : 'monthly'}. Finish that one first. <button type="button" className="link" onClick={() => { setPlan(started.plan); setCycle(started.cycle); setSeats(started.seats); setCheckout(null); }}>Go back to it</button></p>}
              <button type="button" className="btn btn-lg btn-primary mt-5" style={{ minHeight: 48 }} disabled={busy !== null || waiting !== null || Boolean(started && !sameAsStarted)} onClick={() => void choose(plan)}>{busy === plan ? 'Preparing…' : started && sameAsStarted ? 'Finish your payment' : 'Continue to payment'}</button>
              <p className="mute m-0 mt-2 text-center text-xs">You are charged only after you confirm on the payment form.</p>
            </aside>
          </div>
        </>
      )}

      {checkout && data && (
        <div ref={checkoutRef} className="bleed bleed-pad" style={{ paddingTop: 24, paddingBottom: 32, borderTop: '1px solid var(--line)' }}>
          <div className="mx-auto max-w-[760px]">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="h15 flex-1">Pay for {BILLING_CATALOG[checkout.plan].name}: {usd(purchaseTotal(checkout.plan, cycle, seats))} {cycle === 'annual' ? 'for one year' : 'a month'}</h2>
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
          </div>
        </div>
      )}
    </div>
  );
}
