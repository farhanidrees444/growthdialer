import type { Metadata } from "next";
import { Site, Top } from "@/components/marketing/site/Site";
import { withShareMeta } from "@/lib/marketing/share-metadata";

export const metadata: Metadata = withShareMeta({
  title: "Terms of service",
  description: "The terms for using GrowthDialer: lawful calling, accounts, payment and changes.",
  alternates: { canonical: "https://growthdialer.com/terms" },
});

export default function Page() {
  return (
    <Site>
      <Top cta={false} title="Terms of service" lede="The agreement between you and GrowthDialer when you use the app, in plain words." fine="Last changed 24 December 2026" />
      <div className="gd-wrap gd-sec-tight"><article className="gd-text">
        <h2>Calling lawfully</h2>
        <p>You decide who to call and what to say, so you are responsible for following the law where you and the person you call are. That includes consent, do-not-call lists, calling hours and rules about recording, such as the TCPA in the United States. The checks in GrowthDialer help you. They do not replace that responsibility.</p>
        <p>You may not use GrowthDialer for fraud, harassment, false caller identity or automated calls to people who did not agree to them. We can stop an account that does.</p>
        <h2>Your account</h2>
        <p>Keep your password to yourself. You are responsible for what is done from your account and by the people you invite. Tell us at once if you think someone else got in.</p>
        <h2>Free trial</h2>
        <p>A new account has a free trial with limited days and minutes. It ends by itself. Nothing is charged unless you choose a plan and pay.</p>
        <h2>Plans and payment</h2>
        <p>Plans are paid ahead, monthly or yearly, for each seat, in US dollars. Calls beyond your plan and calls to other countries cost more, and are paid from the balance you add. Extra phone numbers have their own price, which you see before you add one. Taxes may be added.</p>
        <p>You can cancel at any time. Your plan then runs until the end of the period you paid for.</p>
        <h2>Your data</h2>
        <p>Your leads, notes and recordings are yours. We use them only to run the service, as the <a href="/privacy">privacy policy</a> explains. You can export your leads and calls while your account is open.</p>
        <h2>If something goes wrong</h2>
        <p>We work to keep calls running but cannot promise that the service never stops. GrowthDialer is not for emergency calls. Do not rely on it to reach emergency services.</p>
        <h2>Changes</h2>
        <p>The app changes often. When we change these terms in a way that matters to you, we tell you by email or in the app before it applies.</p>
        <h2>Questions</h2>
        <p>Write to <a href="mailto:hello@growthdialer.com">hello@growthdialer.com</a>.</p>
      </article></div>
    </Site>
  );
}
