'use client';

import { track } from '@/lib/analytics/client';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, Minus, Plus } from 'lucide-react';
import { Drawer, LoadError, PageHeader, Tabs } from '@/components/v2/ui';
import { SetRow } from '@/components/v2/set';
import { AddFunds, BalanceHistory, useWallet } from '@/components/v2/calling-balance';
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
  /** A new account's free trial, or a plan that ended. */
  trial?: { daysLeft: number; usedMinutes: number; minutes: number; over: boolean; why: 'days' | 'minutes' | null; lapsed: boolean } | null;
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
  const [choosing, setChoosing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [list, setList] = useState<'payments' | 'balance'>('payments');
  const { wallet, reload: reloadWallet } = useWallet();
  const fundsTimers = useRef<number[]>([]);
  // The balance changes when the payment is confirmed, a few seconds after paying.
  const fundsPaid = useCallback(() => {
    setMsg({ ok: true, text: 'Thank you. Your balance updates as soon as the payment is confirmed.' });
    setList('balance');
    fundsTimers.current = [3000, 8000, 20000].map((ms) => window.setTimeout(() => void reloadWallet(), ms));
  }, [reloadWallet]);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('funds')) { window.history.replaceState(null, '', window.location.pathname); queueMicrotask(fundsPaid); }
    return () => fundsTimers.current.forEach((t) => window.clearTimeout(t));
  }, [fundsPaid]);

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
          const bought = BILLING_CATALOG[j.plan as BillingPlan];
          if (bought) track('plan_bought', { plan: j.plan, cycle: j.billingCycle, seats: j.seats, value: (j.billingCycle === 'annual' ? bought.annualBilled : bought.monthly) * j.seats, currency: 'USD', transaction_id: waiting });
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
      if (res.status === 409) { setMsg({ ok: false, text: 'We could not start this payment because an earlier one is still open. Try again in a minute. You have not been charged.' }); return; }
      if (!res.ok || !j.sessionId || !j.intentId) throw new Error(String(res.status));
      track('checkout_started', { plan, cycle, seats, flow: 'embedded' });
      setCheckout({ plan, sessionId: j.sessionId, intentId: j.intentId });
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
  const trial = !paid ? data?.trial ?? null : null;
  const seatWord = (n: number) => `${n} ${n === 1 ? 'seat' : 'seats'}`;
  const closeChoosing = () => { setChoosing(false); setCheckout(null); };

  return (
    <div className="fit" style={{ overflowY: 'auto' }}>
      <PageHeader title="Plan and billing" sub="" />
      {failed && !data && <div className="py-4"><LoadError retry={() => void load()} /></div>}
      {msg && <div role={msg.ok ? 'status' : 'alert'} className={`strip bleed ${msg.ok ? '' : 'bad'}`}>{msg.text}</div>}
      {waiting && <div role="status" className="strip bleed">Confirming your subscription. This takes a few seconds…</div>}
      {!data && !failed && <div className="flex flex-col gap-5 py-6"><span className="skel" style={{ height: 40 }} /><span className="skel" style={{ height: 180 }} /><span className="skel" style={{ height: 160 }} /></div>}

      {data && (
        <>
          <div className="plan-now bleed">
            {paid && planInfo ? (
              <>
                <div className="grow">
                  <h2 className="h22">{planInfo.name} <span className={`tag ${data.cancelAtPeriodEnd ? 'tag-amber' : 'tag-green'}`} style={{ verticalAlign: 'middle', marginLeft: 6 }}>{data.cancelAtPeriodEnd ? 'Ends soon' : 'Active'}</span></h2>
                  <p className="mute m-0 mt-1">{seatWord(data.seats)}, billed {data.billingCycle === 'annual' ? 'once a year' : 'every month'}.{data.currentPeriodEnd ? ` ${data.cancelAtPeriodEnd ? 'Your plan ends on' : 'Renews on'} ${longDate(data.currentPeriodEnd)}.` : ''}</p>
                </div>
                {confirmCancel && !data.cancelAtPeriodEnd ? (
                  <><span>Turn off renewal? You keep the plan until {longDate(data.currentPeriodEnd) || 'the end of this period'}.</span><button type="button" className="btn btn-40 btn-end" disabled={busy !== null} onClick={() => void manage('cancel')}>{busy === 'cancel' ? 'Working…' : 'Turn it off'}</button><button type="button" className="btn btn-40" onClick={() => setConfirmCancel(false)}>Keep it on</button></>
                ) : (
                  <><button type="button" className="btn btn-40" disabled={busy !== null} onClick={() => void openPayments()}>{busy === 'portal' ? 'Opening…' : 'Payment details'}</button>{data.cancelAtPeriodEnd ? <button type="button" className="btn btn-40 btn-primary" disabled={busy !== null} onClick={() => void manage('keep')}>{busy === 'keep' ? 'Working…' : 'Keep my plan'}</button> : <button type="button" className="btn btn-40" disabled={busy !== null} onClick={() => setConfirmCancel(true)}>Turn off renewal</button>}</>
                )}
              </>
            ) : (
              <>
                <div className="grow">
                  <h2 className="h22">{trial ? (trial.lapsed ? 'Your plan has ended' : trial.over ? 'Your free trial has ended' : 'Free trial') : free ? 'Free trial' : 'No plan yet'}</h2>
                  <p className="mute m-0 mt-1">{trial
                    ? trial.lapsed ? 'Choose a plan to keep calling. Your leads, calls and recordings are still here.'
                      : trial.over ? `${trial.why === 'minutes' ? `The ${trial.minutes} trial minutes are used.` : 'The trial week is over.'} Choose a plan to keep calling. Your leads, calls and recordings are still here.`
                      : `${trial.daysLeft} ${trial.daysLeft === 1 ? 'day' : 'days'} left. No card on file. Power dialer calls to the US and Canada, from a GrowthDialer number. Recording and the other tools open with a plan.`
                    : free ? 'Everything but the AI Receptionist is open, and no card is on file.' : 'Choose a plan to keep calling.'}</p>
                </div>
                <button type="button" className="btn btn-lg btn-primary" disabled={waiting !== null} onClick={() => setChoosing(true)}>Choose a plan</button>
              </>
            )}
          </div>

          <div style={{ maxWidth: 860, paddingBottom: 32 }}>
            {paid && <SetRow id="change" title="Plan and seats" text="To change your plan or seats, contact support so you are not billed twice." />}
            {trial && !trial.lapsed ? (
              <SetRow id="mins" title="Trial minutes" text={`${trial.minutes - trial.usedMinutes} of ${trial.minutes} left.`}>
                <span className="use-meter" role="img" aria-label={`${Math.round((1 - trial.usedMinutes / trial.minutes) * 100)}% left`}><span style={{ width: `${(1 - trial.usedMinutes / trial.minutes) * 100}%` }} /></span>
              </SetRow>
            ) : wallet?.ready && !trial && (
              <SetRow id="mins" title="Calls to the US and Canada" text={`${wallet.month.usedMinutes.toLocaleString('en-US')} of ${wallet.month.includedMinutes.toLocaleString('en-US')} minutes used this month. They are part of ${paid ? 'your plan' : 'the trial'}.`}>
                <span className="use-meter" role="img" aria-label={`${Math.min(100, Math.round((wallet.month.usedMinutes / Math.max(1, wallet.month.includedMinutes)) * 100))}% used`}><span style={{ width: `${Math.min(100, (wallet.month.usedMinutes / Math.max(1, wallet.month.includedMinutes)) * 100)}%` }} /></span>
              </SetRow>
            )}
            {wallet?.ready && !trial && (
              <SetRow id="bal" title="Calling balance" text="Pays for calls to other countries, and for calls after the month's minutes are used.">
                <b className="num h22" style={{ color: wallet.balance < 0 ? 'var(--bad)' : undefined }}>{usd(wallet.balance)}</b>
                {wallet.canAdd && <button type="button" className="btn btn-40" onClick={() => setAdding(true)}>Add funds</button>}
              </SetRow>
            )}
            <SetRow id="nums" title="Phone numbers" text={trial && !numbers ? 'You call from a GrowthDialer number on the trial. Your own comes with a plan.' : numbers === null ? `${BILLING_CATALOG[paid && planInfo ? data.plan as BillingPlan : plan].name} holds ${LIMITS[paid && planInfo ? data.plan as BillingPlan : plan].numbers}.` : `You have ${numbers}.${paid && planInfo ? ` ${planInfo.name} holds ${LIMITS[data.plan as BillingPlan].numbers}.` : ''}`}><Link href="/v2/numbers" className="btn btn-40 no-underline">Manage numbers</Link></SetRow>

            <div className="pt-7">
              <Tabs label="History" value={list} onChange={setList} options={[{ value: 'payments', label: 'Payments' }, { value: 'balance', label: 'Balance history' }]} />
              <div className="pt-3">
                {list === 'balance' ? <BalanceHistory entries={wallet?.entries ?? []} />
                  : !paid || (payments && payments.length === 0) ? <p className="mute m-0 mt-1">Your plan payments are listed here after the first one.</p>
                  : payments === null ? <span className="skel mt-3 block" style={{ height: 60 }} />
                  : payments.map((p) => (
                      <div key={p.id} className="set-row" style={{ minHeight: 48, padding: '8px 0' }}><span className="set-text">{longDate(p.date)}</span><span className="mute">{[p.status ? p.status.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : '', p.paymentMethod].filter(Boolean).join(', ')}</span><b className="num font-semibold">{money(p.amount, p.currency)}</b></div>
                    ))}
              </div>
            </div>
          </div>

          {wallet?.ready && <AddFunds open={adding} onClose={() => setAdding(false)} wallet={wallet} sandbox={Boolean(data.sandbox)} onPaid={fundsPaid} />}

          <Drawer wide open={choosing && !paid} onClose={closeChoosing} title={checkout ? `Pay for ${BILLING_CATALOG[checkout.plan].name}` : 'Choose a plan'} sub={checkout ? 'You are charged only after you confirm below.' : 'Every plan includes calls to the US and Canada. Change or cancel any time.'}>
            {checkout ? (
              <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
                <div className="mx-auto max-w-[620px]">
                  <div className="sum"><span>{BILLING_CATALOG[checkout.plan].name}, {seatWord(seats)}, {cycle === 'annual' ? 'paid for one year' : 'paid monthly'}</span><b className="num">{usd(total)}</b></div>
                  <div className="sum line"><span>{cycle === 'annual' ? 'Renews every year at' : 'Renews every month at'}</span><b className="num">{usd(total)}</b></div>
                  <div className="mt-4 rounded-xl p-4" style={{ background: '#111114', color: '#ededef' }}>
                    <SecureCheckout
                      configurationId={checkout.sessionId}
                      sandbox={Boolean(data.sandbox)}
                      returnUrl={`${window.location.origin}/checkout/complete?intent=${checkout.intentId}`}
                      onComplete={() => { setWaiting(checkout.intentId); closeChoosing(); }}
                    />
                  </div>
                  <button type="button" className="btn mt-4" onClick={() => setCheckout(null)}>Back to plans</button>
                </div>
              </div>
            ) : (
              <>
                <div className="min-h-0 flex-1 overflow-y-auto">
                  <div className="px-6 pb-4"><Tabs label="How often you pay" value={cycle} onChange={(v) => setCycle(v)} options={[{ value: 'monthly', label: 'Monthly' }, { value: 'annual', label: 'Yearly, save 20%' }]} /></div>
                  <fieldset className="plans" style={{ borderTop: '1px solid var(--line)' }}>
                    <legend className="sr-only">Plan</legend>
                    {PLANS.map((key) => {
                      const p = BILLING_CATALOG[key];
                      return (
                        <label key={key} data-on={plan === key}>
                          <span className="name"><input type="radio" name="plan" checked={plan === key} onChange={() => setPlan(key)} />{p.name}</span>
                          <span className="price"><b className="num">${cycle === 'annual' ? p.annual : p.monthly}</b><span className="mute">per seat each month</span></span>
                          <ul className="plan-list">{FEATURES[key].map((f) => <li key={f}><Check size={15} aria-hidden="true" />{f}</li>)}<li><Check size={15} aria-hidden="true" />{LIMITS[key].callMinutes.toLocaleString('en-US')} US and Canada minutes a month</li></ul>
                        </label>
                      );
                    })}
                  </fieldset>
                </div>
                <footer className="plan-foot">
                  <div className="flex items-center gap-2">
                    <span id="seats-label" className="t">Seats</span>
                    <button type="button" className="btn btn-40 w-10 !px-0" aria-label="One seat less" disabled={seats <= 1} onClick={() => changeSeats(seats - 1)}><Minus size={15} aria-hidden="true" /></button>
                    <input aria-labelledby="seats-label" inputMode="numeric" value={seats} onChange={(e) => changeSeats(Number(e.target.value.replace(/\D/g, '')))} className="num seats" />
                    <button type="button" className="btn btn-40 w-10 !px-0" aria-label="One seat more" onClick={() => changeSeats(seats + 1)}><Plus size={15} aria-hidden="true" /></button>
                  </div>
                  <div className="grow">
                    <b className="num">{usd(total)}</b> <span className="mute">{cycle === 'annual' ? `for one year, ${usd(total / 12)} a month` : 'a month'} for {BILLING_CATALOG[plan].name}, {seatWord(seats)}</span>
                  </div>
                  <button type="button" className="btn btn-lg btn-primary" disabled={busy !== null} onClick={() => void choose(plan)}>{busy === plan ? 'Preparing…' : 'Continue to payment'}</button>
                </footer>
              </>
            )}
          </Drawer>
        </>
      )}
    </div>
  );
}
