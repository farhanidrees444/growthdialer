"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, Minus, ShieldCheck, Sparkles } from "lucide-react";
import { useSupabaseSession } from "@/lib/supabase/hooks";
import {
  PLAN_ORDER,
  PLAN_LABELS,
  type FeatureKey,
  type PlanKey,
} from "@/lib/plan/plan-gates";
import { cn } from "@/lib/utils";
import { APP_SIGNUP } from "@/components/marketing/v2/copy";
import { Faq, SectionHead } from "@/components/marketing/v2/Sections";
import { BILLING_CATALOG } from "@/lib/billing/catalog";
import { ANNUAL_DISCOUNT_PCT, TRIAL_DAYS, usd } from "@/lib/marketing/plan-pricing";
import { STATUS_LABEL } from "@/lib/marketing/feature-status";
import { Reveal } from "@/components/ui/reveal";

type PaidPlan = "starter" | "growth" | "pro";
type Cycle = "monthly" | "annual";

const PAID_PLANS: PaidPlan[] = ["starter", "growth", "pro"];

const PRICE = BILLING_CATALOG;

const PLAN_COPY = {
  starter: {
    title: "Starter",
    eyebrow: "Solo reps",
    description:
      "Dial faster from your browser, keep a recording and transcript of every recorded call, and log calls to HubSpot.",
    features: [
      "Get through your list faster — parallel dialing rings up to 5 numbers at once",
      "Stay on the phone, not the keypad — power dialing and click-to-call in the browser",
      "Find what was said later — recordings and transcripts",
      "Skip the voicemail greetings — voicemail detection",
      "Keep HubSpot current — calls logged when you disposition",
      "Call from a local number (up to 1)",
    ],
  },
  growth: {
    title: "Growth",
    eyebrow: "Growing sales teams",
    description:
      "Everything in Starter, plus notes that write themselves and the data to coach your team.",
    features: [
      "Skip the note-taking — AI summary after each recorded call",
      "See which calls went well — AI call scoring",
      "Spot who needs help — coaching dashboard and leaderboard",
      `Follow up on schedule — call sequences (${STATUS_LABEL.beta.toLowerCase()})`,
      "Call from up to 3 local numbers",
    ],
  },
  pro: {
    title: "Pro",
    eyebrow: "High-volume teams",
    description:
      "Everything in Growth, plus live coaching on calls in progress and priority support.",
    features: [
      "Help a rep mid-call — listen, whisper, barge, or take over",
      "See who's on a call right now — live monitor",
      "Coaching without the prep — weekly coaching reports",
      "Let reps review their own calls — self-coaching view",
      "Get answers sooner — priority support",
      "No cap on local numbers",
    ],
  },
} as const;

const FEATURE_ROWS: Array<{
  section: string;
  rows: Array<{
    label: string;
    key?: FeatureKey;
    values?: Record<PaidPlan, string | boolean>;
  }>;
}> = [
  {
    section: "Dialing",
    rows: [
      { label: "AI dialer", key: "ai_dialer" },
      {
        label: "Parallel dialing (up to 5 lines)",
        values: { starter: true, growth: true, pro: true },
      },
      { label: "Unlimited calls", key: "unlimited_calls" },
      { label: "Voicemail detection", key: "voicemail_detection" },
      {
        label: "Local numbers",
        values: { starter: "1", growth: "3", pro: "Unlimited" },
      },
      { label: "Sequences", key: "sequences" },
    ],
  },
  {
    section: "AI Intelligence",
    rows: [
      { label: "Recordings", key: "recordings" },
      { label: "Transcripts", key: "transcripts" },
      { label: "AI call scoring", key: "ai_call_scoring" },
      { label: "Post-call summaries", key: "post_call_summaries" },
    ],
  },
  {
    section: "Coaching",
    rows: [
      { label: "Coaching dashboard", key: "coaching_dashboard" },
      { label: "Live monitor", key: "live_monitor" },
      { label: "Whisper, barge, takeover", key: "whisper_barge_takeover" },
      { label: "Weekly coaching reports", key: "weekly_coaching_reports" },
      { label: "Self-coaching view", key: "self_coaching_view" },
    ],
  },
  {
    section: "Team",
    rows: [
      { label: "Leaderboard", key: "leaderboard" },
      { label: "HubSpot call logging", key: "crm_sync" },
      { label: "Priority support", key: "priority_support" },
    ],
  },
  {
    section: "Platform",
    rows: [
      { label: "API access", key: "api_access" },
      { label: "Webhooks", key: "webhooks" },
      { label: "Advanced integrations", key: "integrations_nango" },
    ],
  },
];

const COMPETITORS = [
  { name: "Orum", note: "Enterprise sales floor tooling" },
  { name: "Nooks", note: "AI dialing for larger teams" },
  { name: "PhoneBurner", note: "Power dialing with annual commitments" },
  { name: "Kixie", note: "Calling and SMS for CRM workflows" },
  {
    name: "GrowthDialer",
    note: "AI dialer, coaching, and no annual lock-in",
    highlight: true,
  },
];

const FAQS = [
  {
    q: "Is there a free trial?",
    a: `Yes. Every new account gets a ${TRIAL_DAYS}-day free trial, and you don’t need a credit card to start it. A paid subscription begins only when you complete checkout, and your exact recurring total and any taxes are shown before you pay.`,
  },
  {
    q: "Can I pay monthly?",
    a: `Yes. Every plan is available monthly with no annual contract. Annual billing is optional and saves ${ANNUAL_DISCOUNT_PCT}% — for example, Starter is ${usd(PRICE.starter.monthly)}/seat/mo monthly or ${usd(PRICE.starter.annual)}/seat/mo billed annually (${usd(PRICE.starter.annualBilled)} per seat per year).`,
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
    q: "Which plan includes coaching?",
    a: "Growth includes the coaching dashboard and leaderboard. Pro adds live coaching: managers can listen to live calls, whisper to the rep, barge in, or take over, plus weekly coaching reports.",
  },
  {
    q: "Are CRM integrations live?",
    a: `HubSpot is ${STATUS_LABEL.live.toLowerCase()} on every plan and logs each call to the contact when you disposition it. Salesforce and other connectors are ${STATUS_LABEL.dev.toLowerCase()}, and a public API and webhooks are on the roadmap. Recordings, transcripts, and disposition history stay exportable in the meantime.`,
  },
] as const;

const noopSubscribe = () => () => {};
const readHighlightParam = () =>
  new URLSearchParams(window.location.search).get("highlight");

function planIndex(plan: PlanKey) {
  return PLAN_ORDER.indexOf(plan);
}

/**
 * Honesty overrides (statuses from lib/marketing/feature-status.ts):
 * sequences are in beta; the public API, webhooks, and advanced
 * integrations are on the roadmap and not included in any plan yet.
 */
function included(
  plan: PaidPlan,
  row: { key?: FeatureKey; values?: Record<PaidPlan, string | boolean> },
) {
  if (row.key === "sequences")
    return plan === "starter" ? false : STATUS_LABEL.beta;
  if (
    row.key === "api_access" ||
    row.key === "webhooks" ||
    row.key === "integrations_nango"
  )
    return plan === "pro" ? STATUS_LABEL.roadmap : false;
  if (row.values) return row.values[plan];
  if (!row.key) return false;
  const value = {
    starter: {
      ai_dialer: true,
      unlimited_calls: true,
      recordings: true,
      transcripts: true,
      voicemail_detection: true,
      local_numbers_limit: 1,
      crm_sync: true,
      ai_call_scoring: false,
      post_call_summaries: false,
      coaching_dashboard: false,
      live_monitor: false,
      whisper_barge_takeover: false,
      sequences: false,
      leaderboard: false,
      weekly_coaching_reports: false,
      api_access: false,
      webhooks: false,
      self_coaching_view: false,
      integrations_nango: false,
      priority_support: false,
    },
    growth: {
      ai_dialer: true,
      unlimited_calls: true,
      recordings: true,
      transcripts: true,
      voicemail_detection: true,
      local_numbers_limit: 3,
      crm_sync: true,
      ai_call_scoring: true,
      post_call_summaries: true,
      coaching_dashboard: true,
      live_monitor: false,
      whisper_barge_takeover: false,
      sequences: true,
      leaderboard: true,
      weekly_coaching_reports: false,
      api_access: false,
      webhooks: false,
      self_coaching_view: false,
      integrations_nango: false,
      priority_support: false,
    },
    pro: {
      ai_dialer: true,
      unlimited_calls: true,
      recordings: true,
      transcripts: true,
      voicemail_detection: true,
      local_numbers_limit: -1,
      crm_sync: true,
      ai_call_scoring: true,
      post_call_summaries: true,
      coaching_dashboard: true,
      live_monitor: true,
      whisper_barge_takeover: true,
      sequences: true,
      leaderboard: true,
      weekly_coaching_reports: true,
      api_access: true,
      webhooks: true,
      self_coaching_view: true,
      integrations_nango: true,
      priority_support: true,
    },
  }[plan][row.key];
  return typeof value === "number"
    ? value === -1
      ? "Unlimited"
      : String(value)
    : value;
}

function StatusChip({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
      {label}
    </span>
  );
}

function FeatureValue({ value }: { value: string | boolean }) {
  if (typeof value === "string") {
    if (value === STATUS_LABEL.beta || value === STATUS_LABEL.roadmap) {
      return (
        <div className="flex justify-center">
          <StatusChip label={value} />
        </div>
      );
    }
    return <span className="text-sm font-medium text-zinc-700">{value}</span>;
  }
  return value ? (
    <Check className="mx-auto h-4 w-4 text-emerald-600" strokeWidth={3} />
  ) : (
    <Minus className="mx-auto h-4 w-4 text-zinc-300" />
  );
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
  const ref = useRef<HTMLDivElement>(null);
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
    <motion.div
      ref={ref}
      id={`plan-${plan}`}
      animate={
        highlighted
          ? {
              boxShadow: [
                "0 0 0 rgba(109,40,217,0)",
                "0 0 44px rgba(109,40,217,0.28)",
                "0 0 0 rgba(109,40,217,0)",
              ],
            }
          : undefined
      }
      transition={{ duration: 1.6, repeat: highlighted ? 2 : 0 }}
      className={cn(
        "pm-card relative flex h-full flex-col p-8",
        plan === "growth" &&
          "border-zinc-950/[0.16] shadow-[0_24px_56px_-20px_rgba(9,9,11,0.22)] ring-1 ring-zinc-950/[0.06]",
      )}
    >
      {plan === "growth" && (
        <div className="absolute -top-3 left-8 rounded-full bg-zinc-950 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-white">
          Most popular
        </div>
      )}
      {current && (
        <div className="absolute right-6 top-6 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
          Current plan
        </div>
      )}

      <p className="pm-eyebrow !mb-3">{PLAN_COPY[plan].eyebrow}</p>
      <h2 className="pm-h-card !text-2xl">{PLAN_COPY[plan].title}</h2>
      <p className="mt-2 min-h-12 text-sm leading-relaxed text-zinc-500">
        {PLAN_COPY[plan].description}
      </p>

      <div className="mt-6">
        <div className="flex items-end gap-2">
          <AnimatePresence mode="wait">
            <motion.span
              key={`${plan}-${cycle}-${unit}`}
              initial={{ y: 8, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -8, opacity: 0 }}
              className="font-display text-5xl font-semibold tracking-tight text-zinc-950 tabular-nums"
            >
              ${unit}
            </motion.span>
          </AnimatePresence>
          <span className="pb-2 text-sm text-zinc-500">/ seat / mo</span>
        </div>
        {cycle === "annual" ? (
          <p className="mt-2 text-xs text-zinc-500">
            Billed {usd(PRICE[plan].annualBilled)} per seat annually, or{" "}
            {usd(PRICE[plan].monthly)}/seat/mo billed monthly.
          </p>
        ) : (
          <p className="mt-2 text-xs text-zinc-500">
            Or {usd(PRICE[plan].annual)}/seat/mo billed annually (
            {usd(PRICE[plan].annualBilled)} per seat per year).
          </p>
        )}
      </div>

      <div className="mt-6 rounded-2xl border border-zinc-950/[0.08] bg-zinc-50 p-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-zinc-700">Seats</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Fewer seats"
              onClick={() => setSeats(Math.max(1, seats - 1))}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-zinc-950/[0.10] bg-white text-zinc-600 transition hover:border-zinc-950/25"
            >
              -
            </button>
            <span className="w-8 text-center text-sm font-semibold text-zinc-950 tabular-nums">
              {seats}
            </span>
            <button
              type="button"
              aria-label="More seats"
              onClick={() => setSeats(Math.min(500, seats + 1))}
              className="flex h-7 w-7 items-center justify-center rounded-full border border-zinc-950/[0.10] bg-white text-zinc-600 transition hover:border-zinc-950/25"
            >
              +
            </button>
          </div>
        </div>
        <p className="mt-2 text-xs text-zinc-500">
          Total:{" "}
          <span className="font-semibold text-zinc-950 tabular-nums">
            ${total.toLocaleString("en-US")}
          </span>{" "}
          / {cycle === "annual" ? "year" : "month"}
        </p>
      </div>

      <ul className="mt-6 space-y-2.5">
        {PLAN_COPY[plan].features.map((feature) => (
          <li key={feature} className="pm-tick">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-700">
              <Check className="h-3 w-3" strokeWidth={3} />
            </span>
            {feature}
          </li>
        ))}
      </ul>

      <Link
        href={current || lower ? "/billing" : signupUrl}
        aria-label={`${cta}: ${PLAN_COPY[plan].title}`}
        className={cn(
          "pm-btn mt-8 w-full justify-center",
          current || lower ? "pm-btn-secondary" : "pm-btn-primary",
        )}
      >
        {cta} {!current && !lower && <ArrowRight className="h-4 w-4" />}
      </Link>
    </motion.div>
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
    <main>
      {/* Hero */}
      <section className="relative overflow-hidden px-5 pb-14 pt-36 sm:pb-16 sm:pt-44 lg:px-8">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="pm-dot-grid pm-fade-hero absolute inset-0 opacity-70" />
          <div className="pm-glow-top absolute inset-x-0 top-0 h-[420px]" />
        </div>
        <div className="pm-container-narrow relative text-center">
          <Reveal>
            <p className="pm-eyebrow pm-eyebrow-centered">
              <Sparkles className="mr-2 inline h-3.5 w-3.5 text-[#6d28d9]" />
              Pricing
            </p>
            <h1 className="pm-h-display">
              Pricing that scales with your sales floor.
            </h1>
            <p className="pm-lead mx-auto mt-6 max-w-2xl">
              Start with a focused calling workspace. Add call intelligence and
              a clearer view of your sales floor as your team grows.
            </p>
          </Reveal>
          <Reveal delay={120}>
            <div className="mt-8 inline-flex rounded-full border border-zinc-950/[0.10] bg-white p-1 shadow-sm">
              {(["monthly", "annual"] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setCycle(item)}
                  className={cn(
                    "relative rounded-full px-5 py-2 text-sm font-semibold transition",
                    cycle === item
                      ? "text-white"
                      : "text-zinc-500 hover:text-zinc-800",
                  )}
                >
                  {cycle === item && (
                    <motion.span
                      layoutId="billing-pill"
                      className="absolute inset-0 rounded-full bg-zinc-950"
                    />
                  )}
                  <span className="relative z-10 capitalize">{item}</span>
                  {item === "annual" && (
                    <span
                      className={cn(
                        "relative z-10 ml-2 rounded-full px-2 py-0.5 text-[10px] font-bold",
                        cycle === item
                          ? "bg-emerald-400/20 text-emerald-200"
                          : "bg-emerald-100 text-emerald-800",
                      )}
                    >
                      Save {ANNUAL_DISCOUNT_PCT}%
                    </span>
                  )}
                </button>
              ))}
            </div>
            <p className="mt-5 text-xs text-zinc-500">
              Clear seat pricing · Monthly or annual billing · Cancel automatic
              renewal anytime
            </p>
          </Reveal>
        </div>
      </section>

      <section
        className="pm-container pb-12"
        aria-label="Built for clearer conversations"
      >
        <div className="relative overflow-hidden rounded-[28px] bg-[#090c10] min-h-52 sm:min-h-72">
          <Image
            src="/billing/conversation-sculpture.webp"
            alt=""
            fill
            sizes="(max-width: 768px) 100vw, 1200px"
            className="object-cover hue-rotate-[85deg] saturate-125"
            priority
          />
          <div className="relative z-10 max-w-md bg-gradient-to-r from-black/80 via-black/50 to-transparent p-8 sm:p-12 min-h-52 sm:min-h-72">
            <p className="text-[10px] font-semibold uppercase tracking-[.24em] text-violet-200">
              Every conversation counts
            </p>
            <h2 className="mt-4 text-2xl sm:text-3xl font-semibold tracking-tight !text-white">
              Your next stage of growth.{" "}
              <br />A clearer signal.
            </h2>
            <p className="mt-4 text-sm leading-relaxed !text-zinc-300">
              One workspace for the people, conversations and insights that move
              your business forward.
            </p>
          </div>
        </div>
      </section>

      {/* Plan cards */}
      <section className="pm-container pb-4">
        <div className="grid gap-5 lg:grid-cols-3">
          {PAID_PLANS.map((plan, i) => (
            <Reveal key={plan} delay={i * 90} className="h-full">
              <PlanCard
                plan={plan}
                cycle={cycle}
                currentPlan={currentPlan}
                seats={seats[plan]}
                setSeats={seatSetter[plan]}
                checkoutAvailable={checkoutAvailable}
              />
            </Reveal>
          ))}
        </div>
        <p className="pm-caption mt-6 text-center">
          All prices per seat, USD, before applicable taxes. Annual plans are
          billed once per year. Calling, messaging and phone-number usage may
          cost extra.
        </p>
      </section>

      {/* Feature comparison */}
      <section className="pm-section-tight">
        <div className="pm-container">
          <SectionHead
            eyebrow="Compare plans"
            title="Everything, line by line."
          />
          <Reveal>
            <div className="pm-card overflow-hidden !p-0">
              <div className="grid grid-cols-[1.3fr_repeat(3,1fr)] border-b border-zinc-950/[0.08] bg-zinc-50/70 px-5 py-4 text-sm font-semibold text-zinc-950">
                <span>Feature</span>
                {PAID_PLANS.map((plan) => (
                  <span key={plan} className="text-center">
                    {PLAN_LABELS[plan]}
                  </span>
                ))}
              </div>
              {FEATURE_ROWS.map((group) => (
                <div key={group.section}>
                  <div className="bg-zinc-50/40 px-5 py-3 text-[11px] font-bold uppercase tracking-[0.18em] text-[#6d28d9]">
                    {group.section}
                  </div>
                  {group.rows.map((row) => (
                    <div
                      key={row.label}
                      className="grid grid-cols-[1.3fr_repeat(3,1fr)] items-center border-t border-zinc-950/[0.06] px-5 py-3.5"
                    >
                      <span className="text-sm text-zinc-700">{row.label}</span>
                      {PAID_PLANS.map((plan) => (
                        <div key={plan} className="text-center">
                          <FeatureValue value={included(plan, row)} />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* Competitor comparison */}
      <section className="pm-section-tight pm-divider bg-zinc-50/60">
        <div className="pm-container">
          <Reveal>
            <div className="mb-8 flex items-center justify-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#6d28d9]" />
              <h2 className="pm-h-group !text-[1.6rem]">
                How GrowthDialer compares
              </h2>
            </div>
          </Reveal>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {COMPETITORS.map((item, i) => (
              <Reveal key={item.name} delay={i * 60}>
                <div
                  className={cn(
                    "pm-card h-full p-5",
                    item.highlight &&
                      "border-zinc-950/[0.16] shadow-[0_18px_44px_-18px_rgba(9,9,11,0.25)]",
                  )}
                >
                  {item.highlight && (
                    <span className="mb-3 inline-block rounded-full bg-zinc-950 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-white">
                      This is us
                    </span>
                  )}
                  <p className="font-semibold text-zinc-950">{item.name}</p>
                  <p className="pm-small mt-1.5">{item.note}</p>
                </div>
              </Reveal>
            ))}
          </div>
          <p className="pm-caption mt-6 text-center">
            Neutral notes on public positioning — verify pricing and features
            with each vendor before buying.
          </p>
        </div>
      </section>

      {/* FAQ */}
      <div className="pm-divider">
        <Faq
          items={FAQS}
          eyebrow="Pricing FAQ"
          title="Questions before you start?"
        />
      </div>

      {/* Final CTA */}
      <section className="pm-dark">
        <div aria-hidden className="pm-dark-grid absolute inset-0" />
        <div
          aria-hidden
          className="pm-dark-glow absolute inset-x-0 top-0 h-[420px]"
        />
        <div className="pm-container relative py-24 text-center sm:py-32">
          <Reveal>
            <p className="pm-eyebrow pm-eyebrow-centered !text-violet-300">
              Get started
            </p>
            <h2 className="pm-h-section-dark mx-auto max-w-3xl">
              Try the dialer on your own calls.
            </h2>
            <p className="pm-lead-dark mx-auto mt-5 max-w-xl">
              Choose the plan that fits your team. Review the full subscription
              total before you purchase.
            </p>
          </Reveal>
          <Reveal delay={140}>
            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <a href={APP_SIGNUP} className="pm-btn pm-btn-white">
                Create your account <ArrowRight className="h-4 w-4" />
              </a>
              <Link href="/demo" className="pm-btn pm-btn-ghostlight">
                See the demo
              </Link>
            </div>
            <p className="mt-7 text-sm text-zinc-400">
              No automatic subscription charge until you complete checkout.
            </p>
          </Reveal>
        </div>
      </section>
    </main>
  );
}
