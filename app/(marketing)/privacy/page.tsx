import type { Metadata } from "next";
import { Site, Top } from "@/components/marketing/site/Site";
import { withShareMeta } from "@/lib/marketing/share-metadata";

export const metadata: Metadata = withShareMeta({
  title: "Privacy policy",
  description: "How GrowthDialer collects, uses and protects your data.",
  alternates: { canonical: "https://growthdialer.com/privacy" },
});

export default function Page() {
  return (
    <Site>
      <Top cta={false} title="Privacy policy" lede="What GrowthDialer keeps about you and the people you call, why, and what you can ask us to do." fine="Last changed 25 December 2026" />
      <div className="gd-wrap gd-sec-tight"><article className="gd-text">
        <h2>Who we are</h2>
        <p>GrowthDialer runs this website and the GrowthDialer app. For questions about your data, write to <a href="mailto:hello@growthdialer.com">hello@growthdialer.com</a>.</p>
        <h2>What we keep</h2>
        <p>Your account: name, email address, picture if you add one, and your settings.</p>
        <p>Your work: the leads you upload, your notes, your calls with their time, length and result, and the texts and messages you receive.</p>
        <p>Recordings and transcripts of the calls you record. Automatic recording is a switch in your settings, and you can turn it off there at any time.</p>
        <p>Your plan and payments. Card details are handled by our payment company; we do not see or keep your card number.</p>
        <h2>Why we keep it</h2>
        <p>To place and receive your calls, write up the ones you record, show you your history, bill you, keep accounts safe and help you when you write to us. We do not sell your data.</p>
        <h2>Who else handles it</h2>
        <p>Companies that carry calls, store data, write transcripts and summaries, send email and take payments work for us and receive only what they need for that job.</p>
        <h2>The people you call</h2>
        <p>You decide who is in your lists. You are responsible for having the right to call them, to record them and to keep their details. If someone you called asks us about their data, we will pass the question to you.</p>
        <h2>Cookies and counting visits</h2>
        <p>We use a few cookies to keep you signed in. We use Google Analytics and a product analytics service to count visits and see which parts of GrowthDialer are used, and only after you press Accept in the cookie message. They may set cookies or use browser storage. They receive page addresses, clicks and simple counts, never your leads, phone numbers, notes or recordings, and we do not use them for ads. If you are signed in, the product analytics service also receives your account id, role, sign-in method, sign-up date, how you first found us, and your plan and number of seats. When a plan starts or is cancelled, our server sends it that change with your account id, whatever you chose in the cookie message. You can change your answer with “Cookie settings” at the bottom of the page. If your browser asks not to be tracked, we do not count your visits.</p>
        <h2>What you can ask for</h2>
        <p>You can export your leads and calls yourself at any time. You can ask us for a copy of your data, a correction, or to delete your account and what is in it. Write to <a href="mailto:hello@growthdialer.com">hello@growthdialer.com</a> from the email address of your account.</p>
        <h2>Changes</h2>
        <p>When we change this page in a way that matters to you, we tell you by email or in the app.</p>
      </article></div>
    </Site>
  );
}
