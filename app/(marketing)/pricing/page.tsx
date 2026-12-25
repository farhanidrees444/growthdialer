import type { Metadata } from "next";
import { whopReady } from "@/lib/billing/whop";
import { Site } from "@/components/marketing/site/Site";
import { PricingPage } from "@/components/pricing/pricing-page";
import { MARKETING_SITE } from "@/lib/marketing/navigation";
import { JsonLd } from "@/components/marketing/v2/JsonLd";
import { PRICING_SUMMARY, TRIAL_DAYS, planOffersJsonLd } from "@/lib/marketing/plan-pricing";
import { withShareMeta } from "@/lib/marketing/share-metadata";
export const metadata: Metadata = withShareMeta({
  title: "Pricing: sales dialer plans per seat",
  description:
    `${PRICING_SUMMARY}. ${TRIAL_DAYS}-day free trial, no credit card. Calls to the US and Canada are included up to each plan’s monthly minutes.`,
  openGraph: { title: "GrowthDialer pricing", description: `${PRICING_SUMMARY}.`, url: `${MARKETING_SITE}/pricing` },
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
          description: "Sales dialer with per-seat monthly or yearly plans.",
          url: `${MARKETING_SITE}/pricing`,
          offers: planOffersJsonLd(`${MARKETING_SITE}/pricing`),
        }}
      />
      <Site><PricingPage checkoutAvailable={whopReady()} /></Site>
    </>
  );
}
