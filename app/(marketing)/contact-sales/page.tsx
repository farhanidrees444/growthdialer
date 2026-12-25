import type { Metadata } from "next";
import { ContactForm } from "./ContactForm";
import { Band, Points, Site, Top } from "@/components/marketing/site/Site";
import { APP_SIGNUP, MARKETING_SITE } from "@/lib/marketing/navigation";
import { withShareMeta } from "@/lib/marketing/share-metadata";

export const metadata: Metadata = withShareMeta({
  title: { absolute: "Talk to the GrowthDialer team" },
  description:
    "Questions about GrowthDialer, a larger team, or custom needs? Send a note and we'll reply within one business day.",
  alternates: { canonical: `${MARKETING_SITE}/contact-sales` },
});

export default function ContactSalesPage() {
  return (
    <Site>
      <Top
        title="Ask us anything about calling"
        lede="A bigger team, a question about a feature, or a walkthrough with your own list. Write to us and a person will answer within one business day."
        cta={false}
        fine={<>Rather write an email? <a href="mailto:hello@growthdialer.com" className="underline underline-offset-4">hello@growthdialer.com</a></>}
        visual={<ContactForm />}
      />
      <Band title="What happens after you send it">
        <Points items={[
          { title: 'A person replies', body: 'Within one business day. If GrowthDialer is not right for you, we will say so.' },
          { title: 'A short call, if you want one', body: 'Twenty minutes on how your team calls today and what you would change.' },
          { title: 'You try it', body: <>Seven days on your own list, no credit card. You can also <a href={APP_SIGNUP} className="underline underline-offset-4">start now</a> without talking to anyone.</> },
        ]} />
      </Band>
    </Site>
  );
}
