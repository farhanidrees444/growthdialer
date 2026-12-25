"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, Check, Minus, Plus } from "lucide-react";
import { useSupabaseSession } from "@/lib/supabase/hooks";
import {
  PLAN_ORDER,
  PLAN_LABELS,
  type PlanKey,
} from "@/lib/plan/plan-gates";
import { Band, EndBand, Questions, Top } from "@/components/marketing/site/Site";
import { BILLING_CATALOG } from "@/lib/billing/catalog";
import { ANNUAL_DISCOUNT_PCT, TRIAL_DAYS, usd } from "@/lib/marketing/plan-pricing";
import { LIMITS, type Limits } from "@/lib/v2/plan";

type PaidPlan = "starter" | "growth" | "pro";
type Cycle = "monthly" | "annual";

const PAID_PLANS: PaidPlan[] = ["starter", "growth", "pro"];

const PRICE = BILLING_CATALOG;

/** Every line here is read from the plan table the app itself uses (lib/v2/plan.ts), so the page cannot promise more than a plan opens. */
const minutes = (plan: PaidPlan) => LIMITS[plan].callMinutes.toLocaleString("en-US");
const PLAN_COPY = {
  starter: {
    title: "Starter",
    description: "For one person who calls. The list dials itself, one call after another.",
    features: [
      "Power dialer and click-to-call",
      "Call recording",
      "Voicemail drop with one key",
      "Inbox for missed calls and voicemail",
      `${LIMITS.starter.numbers} phone number`,
      `${minutes("starter")} minutes to the US and Canada`,
    ],
  },
  growth: {
    title: "Growth",
    description: "For people who are tired of typing notes and missing callbacks.",
    features: [
      "Everything in Starter",
      "Transcript and summary of recorded calls",
      `AI Receptionist, ${LIMITS.growth.receptionistMinutes} minutes a month`,
      `${LIMITS.growth.numbers} phone numbers`,
      `${minutes("growth")} minutes to the US and Canada`,
    ],
  },
  pro: {
    title: "Pro",
    description: "For people who call all day and want more conversations from the same list.",
    features: [
      "Everything in Growth",
      `Parallel dialer, up to ${LIMITS.pro.lines} people at once`,
      "Voicemail detection on every line",
      `AI Receptionist, ${LIMITS.pro.receptionistMinutes} minutes a month`,
      `${LIMITS.pro.numbers} phone numbers`,
      `${minutes("pro")} minutes to the US and Canada`,
    ],
  },
} as const;

type PlanValues = Record<PaidPlan, string | boolean>;
const ALL: PlanValues = { starter: true, growth: true, pro: true };
const each = (read: (l: Limits) => string | boolean): PlanValues => ({ starter: read(LIMITS.starter), growth: read(LIMITS.growth), pro: read(LIMITS.pro) });

const FEATURE_ROWS: Array<{ section: string; rows: Array<{ label: string; values: PlanValues }> }> = [
  {
    section: "Calling",
    rows: [
      { label: "Power dialer and click-to-call", values: ALL },
      { label: "Parallel dialer", values: each((l) => (l.lines > 1 ? `Up to ${l.lines} lines` : false)) },
      { label: "Minutes to the US and Canada, per person", values: each((l) => l.callMinutes.toLocaleString("en-US")) },
      { label: "Voicemail drop", values: ALL },
      { label: "Local numbers", values: each((l) => String(l.numbers)) },
      { label: "Number health and daily cap", values: ALL },
      { label: "Calling hours and do-not-call checks", values: ALL },
    ],
  },
  {
    section: "Incoming calls",
    rows: [
      { label: "Inbox, voicemail, and ringing your own phone", values: ALL },
      { label: "AI Receptionist, minutes a month", values: each((l) => (l.receptionist ? String(l.receptionistMinutes) : false)) },
    ],
  },
  {
    section: "After the call",
    rows: [
      { label: "Recordings of calls over 30 seconds", values: ALL },
      { label: "Transcripts and AI summaries", values: each((l) => l.transcripts) },
      { label: "One history per lead", values: ALL },
    ],
  },
  {
    section: "Team",
    rows: [
      { label: "Reports for each person", values: ALL },
      { label: "Owner, manager, and rep roles", values: ALL },
      { label: "Import and export as CSV", values: ALL },
    ],
  },
];

const FAQS = [
  {
    q: "Is there a free trial?",
    a: `Yes. Every new account gets a ${TRIAL_DAYS}-day free trial with 50 minutes of calls to the US and Canada on the power dialer, and you don’t need a credit card to start it. Your own number, call recording and the rest come with a plan. A paid subscription begins only when you complete checkout, and your exact recurring total and any taxes are shown before you pay.`,
  },
  {
    q: "Can I pay monthly?",
    a: `Yes. Every plan is available monthly with no annual contract. Annual billing is optional and saves ${ANNUAL_DISCOUNT_PCT}%. For example, Starter is ${usd(PRICE.starter.monthly)}/seat/mo monthly or ${usd(PRICE.starter.annual)}/seat/mo billed annually (${usd(PRICE.starter.annualBilled)} per seat per year).`,
  },
  {
    q: "Can I change my plan or seat count?",
    a: "Choose your seat count before purchasing. For an existing subscription, contact support and we’ll change your plan or seats without creating a duplicate subscription.",
  },
  {
    q: "What happens if I downgrade?",
    a: "Your data stays in your workspace. Features that aren’t part of your new plan lock until you upgrade again.",
  },
  {
    q: "Which plan has the parallel dialer?",
    a: `Pro. It rings up to ${LIMITS.pro.lines} people at once and connects you to the one who picks up. Starter and Growth use the power dialer, which calls your list one person after another. The free trial has the power dialer.`,
  },
  {
    q: "What does the AI Receptionist do?",
    a: `It answers the calls you miss, in English. It asks who is calling, why, and when to call back, and puts the message in your Inbox. It starts with a paid Growth plan (${LIMITS.growth.receptionistMinutes} minutes a month) or Pro plan (${LIMITS.pro.receptionistMinutes} minutes a month) and is not part of the free trial. When the minutes are used up, missed calls go to voicemail until the next month.`,
  },
  {
    q: "Are CRM integrations live?",
    a: "Not yet. HubSpot, Salesforce, and other connectors are in development, and a public API and webhooks are on the roadmap. Today you import leads and export leads and calls as CSV files.",
  },
] as const;

const noopSubscribe = () => () => {};
const readHighlightParam = () =>
  new URLSearchParams(window.location.search).get("highlight");

function planIndex(plan: PlanKey) {
  return PLAN_ORDER.indexOf(plan);
}

function FeatureValue({ value }: { value: string | boolean }) {
  if (typeof value === "string") return <>{value}</>;
  return value ? <Check size={18} strokeWidth={2.75} aria-label="Yes" /> : <Minus size={18} aria-label="No" />;
}

function PlanCard({
  plan,
  cycle,
  currentPlan,
  seats,
  setSeats,
  checkoutAvailable,
}: {
  plan: PaidPlan;
  cycle: Cycle;
  currentPlan: PlanKey;
  seats: number;
  setSeats: (value: number) => void;
  checkoutAvailable: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  // Read ?highlight= on the client (not useSearchParams) so the whole pricing
  // page — prices and FAQ answers — stays in the server-rendered HTML.
  const highlighted =
    useSyncExternalStore(
      noopSubscribe,
      readHighlightParam,
      () => null,
    ) === plan;
  const unit = PRICE[plan][cycle];
  const total = (cycle === "annual" ? PRICE[plan].annualBilled : unit) * seats;
  const current = currentPlan === plan;
  const lower = planIndex(currentPlan) > planIndex(plan);
  const selectionPath = `/checkout?plan=${plan}&seats=${seats}&cycle=${cycle}`;
  const signupUrl = checkoutAvailable ? selectionPath : "https://app.growthdialer.com/signup";

  useEffect(() => {
    if (!highlighted || !ref.current) return;
    ref.current.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlighted]);

  const cta = current
    ? "Manage subscription"
    : lower
      ? "Review plan options"
      : !checkoutAvailable
      ? "Create account"
      : "Choose plan";

  return (
    <article ref={ref} id={`plan-${plan}`} data-main={plan === "pro" || undefined} data-picked={highlighted || undefined}>
      <h2>{PLAN_COPY[plan].title}{current && <small>Your plan</small>}</h2>
      <p className="gd-price">
        <b>{usd(unit)}</b>
        <span>per seat, per month<br />{cycle === "annual" ? `${usd(PRICE[plan].annualBilled)} billed once a year` : "billed monthly"}</span>
      </p>
      <p className="gd-plan-for">{PLAN_COPY[plan].description}</p>
      <div className="gd-seats">
        <span>Seats</span>
        <button type="button" aria-label={`Fewer ${PLAN_COPY[plan].title} seats`} disabled={seats <= 1} onClick={() => setSeats(Math.max(1, seats - 1))}><Minus size={16} /></button>
        <output>{seats}</output>
        <button type="button" aria-label={`More ${PLAN_COPY[plan].title} seats`} disabled={seats >= 500} onClick={() => setSeats(Math.min(500, seats + 1))}><Plus size={16} /></button>
        <b>${total.toLocaleString("en-US")} a {cycle === "annual" ? "year" : "month"}</b>
      </div>
      <ul>{PLAN_COPY[plan].features.map((f) => <li key={f}><Check size={16} strokeWidth={2.75} aria-hidden="true" />{f}</li>)}</ul>
      <Link href={current || lower ? "/billing" : signupUrl} aria-label={`${cta}: ${PLAN_COPY[plan].title}`} className="gd-btn" data-kind={plan === "pro" ? "white" : "line"}>
        {cta}{!current && !lower && <ArrowRight size={18} aria-hidden="true" />}
      </Link>
    </article>
  );
}

export function PricingPage({ checkoutAvailable = false }: { checkoutAvailable?: boolean }) {
  const session = useSupabaseSession();
  const [currentPlan, setCurrentPlan] = useState<PlanKey>("trial");
  useEffect(() => {
    let canceled = false;
    void fetch("/api/subscription/status", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!canceled && data?.billingEnabled && data?.active)
          setCurrentPlan(data.plan);
      })
      .catch(() => {});
    return () => {
      canceled = true;
    };
  }, []);
  const [cycle, setCycle] = useState<Cycle>("monthly");
  const [seats, setSeats] = useState<Record<PaidPlan, number>>({
    starter: 1,
    growth: 1,
    pro: 1,
  });

  void session;

  const seatSetter = useMemo(
    () => ({
      starter: (value: number) =>
        setSeats((prev) => ({ ...prev, starter: value })),
      growth: (value: number) =>
        setSeats((prev) => ({ ...prev, growth: value })),
      pro: (value: number) => setSeats((prev) => ({ ...prev, pro: value })),
    }),
    [],
  );

  return (
    <>
      <Top
        title="Pay for the seats that call"
        lede="Start with the dialer. Move up when you want the notes written for you, or five people ringing at once."
        cta={false}
        fine={`Start with ${TRIAL_DAYS} free days of the power dialer. No credit card.`}
      />

      <section className="gd-dark gd-sec-tight">
        <div className="gd-wrap">
          <div className="gd-cycle gd-cycle-top" role="group" aria-label="How you pay">
            <button type="button" aria-pressed={cycle === "monthly"} onClick={() => setCycle("monthly")}>Monthly</button>
            <button type="button" aria-pressed={cycle === "annual"} onClick={() => setCycle("annual")}>Yearly, {ANNUAL_DISCOUNT_PCT}% less</button>
          </div>
          <div className="gd-plans">
            {PAID_PLANS.map((plan) => (
              <PlanCard key={plan} plan={plan} cycle={cycle} currentPlan={currentPlan} seats={seats[plan]} setSeats={seatSetter[plan]} checkoutAvailable={checkoutAvailable} />
            ))}
          </div>
          <p className="gd-small gd-center">Prices are per seat in US dollars, before tax. Yearly plans are paid once a year. Calls beyond the plan’s minutes, calls to other countries and extra numbers cost more.</p>
        </div>
      </section>

      <Band title="Everything in each plan">
        <div className="gd-matrix">
          <table>
            <thead><tr><th scope="col"><span className="sr-only">What you get</span></th>{PAID_PLANS.map((plan) => <th scope="col" key={plan}>{PLAN_LABELS[plan]}</th>)}</tr></thead>
            {FEATURE_ROWS.map((group) => (
              <tbody key={group.section}>
                <tr><th scope="rowgroup" colSpan={4}>{group.section}</th></tr>
                {group.rows.map((row) => (
                  <tr key={row.label}><th scope="row">{row.label}</th>{PAID_PLANS.map((plan) => <td key={plan}><FeatureValue value={row.values[plan]} /></td>)}</tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
        <p className="gd-body"><Link href="/compare" className="gd-link">See what other dialers charge<ArrowRight size={16} aria-hidden="true" /></Link></p>
      </Band>

      <Questions title="Questions about paying" items={FAQS} />
      <EndBand title="Try it before you pay for it." second={{ label: "Play with the demo", href: "/demo" }} />
    </>
  );
}
