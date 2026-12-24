'use client';

import { useState } from 'react';
import { Check } from 'lucide-react';
import { APP_SIGNUP } from '@/lib/marketing/navigation';
import { ANNUAL_DISCOUNT_PCT, PLAN_PRICES, usd } from '@/lib/marketing/plan-pricing';
import { FEATURES } from '@/lib/v2/plan';

export function Plans() {
  const [yearly, setYearly] = useState(false);
  return (
    <>
      <div className="gd-cycle" role="group" aria-label="How you pay">
        <button type="button" aria-pressed={!yearly} onClick={() => setYearly(false)}>Monthly</button>
        <button type="button" aria-pressed={yearly} onClick={() => setYearly(true)}>Yearly, {ANNUAL_DISCOUNT_PCT}% less</button>
      </div>
      <div className="gd-plans">
        {PLAN_PRICES.map((p) => (
          <article key={p.id} data-main={p.id === 'pro' || undefined}>
            <h3>{p.name}</h3>
            <p className="gd-price"><b>{usd(yearly ? p.annual : p.monthly)}</b><span>per seat, per month<br />{yearly ? `${usd(p.annualBilled)} billed once a year` : 'billed monthly'}</span></p>
            <p className="gd-plan-for">{p.description}</p>
            <ul>{FEATURES[p.id].map((f) => <li key={f}><Check size={16} strokeWidth={2.75} aria-hidden="true" />{f}</li>)}</ul>
            <a href={APP_SIGNUP} className="gd-btn" data-kind={p.id === 'pro' ? 'white' : 'line'}>Start free trial</a>
          </article>
        ))}
      </div>
    </>
  );
}
