import type { Metadata } from "next";
import { whopReady } from "@/lib/billing/whop";
import { Navbar, Footer } from "@/components/marketing/v2/Chrome";
import { PricingPage } from "@/components/pricing/pricing-page";
import { MARKETING_SITE } from "@/lib/marketing/navigation";
import { JsonLd } from "@/components/marketing/v2/JsonLd";
import { PRICING_SUMMARY, TRIAL_DAYS, planOffersJsonLd } from "@/lib/marketing/plan-pricing";
import { withShareMeta } from "@/lib/marketing/share-metadata";
export const metadata: Metadata = withShareMeta({
  title: "Pricing — A plan for every sales floor",
  description:
    `${PRICING_SUMMARY}. ${TRIAL_DAYS}-day free trial, no credit card. Calling and messaging usage may cost extra.`,
  openGraph: { title: "GrowthDialer pricing", description: `Clear monthly or annual plans for your sales floor. ${PRICING_SUMMARY}.`, url: `${MARKETING_SITE}/pricing`, images: [{ url: "/billing/conversation-sculpture.webp", width: 1672, height: 941, alt: "GrowthDialer — a clearer signal" }] },
  alternates: { canonical: `${MARKETING_SITE}/pricing` },
});
export default function Pricing() {
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Product",
          name: "GrowthDialer",
          description: "AI sales dialer with per-seat monthly or annual plans.",
          url: `${MARKETING_SITE}/pricing`,
          offers: planOffersJsonLd(`${MARKETING_SITE}/pricing`),
        }}
      />
      <Navbar signupLabel="Create account" />
      <PricingPage checkoutAvailable={whopReady()} />
      <Footer signupLabel="Create account" />
    </>
  );
}
