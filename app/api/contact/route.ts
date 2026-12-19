import { NextRequest } from "next/server";
import { z } from "zod";
import { enforceRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { createServiceClient } from "@/lib/supabase/service";
import { primaryPlatformAdminEmail } from "@/lib/auth/platform-admin";
import { emailSenderConfigured, escapeHtml, sendEmail } from "@/lib/email/send";

/**
 * Contact-sales / demo lead capture.
 *
 * 1. Rate limit (publicForm bucket) + honeypot + minimum fill time.
 * 2. Store in public.marketing_leads (service role; RLS on, no policies).
 * 3. Email the owner (LEADS_NOTIFY_EMAIL, else the primary platform admin).
 * 4. Auto-reply to the submitter when an email sender is configured.
 *
 * If the insert fails (e.g. migration not applied yet) the lead is still
 * emailed and written to the server log, so it is never silently dropped.
 */

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));

const leadSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name.").max(200),
  email: z.string().trim().toLowerCase().max(320).email("Please enter a valid work email."),
  company: z.string().trim().min(1, "Please enter your company.").max(200),
  team_size: optionalText(40),
  message: z.string().trim().min(10, "Please add a few words about what you need.").max(5000),
  intent: z.enum(["sales", "demo"]).optional().default("sales"),
  page_url: optionalText(2000),
  referrer: optionalText(2000),
  utm_source: optionalText(200),
  utm_medium: optionalText(200),
  utm_campaign: optionalText(200),
  utm_term: optionalText(200),
  utm_content: optionalText(200),
  /** Honeypot — real people never see or fill this field. */
  website: z.string().optional(),
  /** ms timestamp when the form was rendered; bots submit instantly. */
  started_at: z.number().optional(),
});

type Lead = z.infer<typeof leadSchema>;

const MIN_FILL_MS = 1500;
const GENERIC_ERROR =
  "We couldn't send your message just now. Please try again in a minute, or email hello@growthdialer.com.";

function notifyAddress(): string {
  return process.env.LEADS_NOTIFY_EMAIL?.trim() || primaryPlatformAdminEmail();
}

function row(label: string, value: string | null | undefined) {
  if (!value) return "";
  return `<tr><td style="padding:4px 12px 4px 0;color:#64748b;vertical-align:top;white-space:nowrap">${label}</td><td style="padding:4px 0;color:#0f172a">${escapeHtml(value)}</td></tr>`;
}

function ownerEmail(lead: Lead, leadId: string | null) {
  const subject = `New ${lead.intent === "demo" ? "demo request" : "sales enquiry"}: ${lead.name} (${lead.company})`;
  const html = `<div style="font-family:-apple-system,Segoe UI,sans-serif;font-size:14px;line-height:1.5">
<h2 style="margin:0 0 12px">New lead from the website</h2>
<table cellpadding="0" cellspacing="0">
${row("Name", lead.name)}
${row("Email", lead.email)}
${row("Company", lead.company)}
${row("Team size", lead.team_size)}
${row("Type", lead.intent)}
${row("Page", lead.page_url)}
${row("Referrer", lead.referrer)}
${row("utm_source", lead.utm_source)}
${row("utm_medium", lead.utm_medium)}
${row("utm_campaign", lead.utm_campaign)}
${row("utm_term", lead.utm_term)}
${row("utm_content", lead.utm_content)}
${row("Lead id", leadId ?? "not stored — see server log")}
</table>
<p style="margin:16px 0 4px;color:#64748b">Message</p>
<div style="white-space:pre-wrap;border-left:3px solid #7c3aed;padding-left:12px">${escapeHtml(lead.message)}</div>
<p style="margin-top:16px;color:#64748b">Reply to this email to answer ${escapeHtml(lead.name)} directly.</p>
</div>`;
  return { subject, html };
}

/**
 * Deliberately generic: it goes to an address anyone can type in, so it does
 * not echo submitted text (that would let the form be used to send spam).
 */
function autoReplyEmail() {
  const subject = "We got your message — GrowthDialer";
  const html = `<div style="font-family:-apple-system,Segoe UI,sans-serif;font-size:14px;line-height:1.6;color:#0f172a">
<p>Hi,</p>
<p>Thanks for getting in touch with GrowthDialer. A real person on our team will read your note and reply within one business day.</p>
<p>If you'd like to try the product in the meantime, you can start a 7-day free trial with no credit card at <a href="https://growthdialer.com">growthdialer.com</a>.</p>
<p>— The GrowthDialer team</p>
<p style="color:#94a3b8;font-size:12px">You're receiving this because this address was entered on our contact form. If that wasn't you, you can ignore this email.</p>
</div>`;
  return { subject, html };
}

export async function POST(req: NextRequest) {
  const limited = await enforceRateLimit(req, "publicForm");
  if (limited) return limited;

  const json = await req.json().catch(() => null);
  const parsed = leadSchema.safeParse(json);
  if (!parsed.success) {
    return Response.json(
      { error: "Please check the highlighted fields.", fields: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }
  const lead = parsed.data;

  // Bot traps: pretend success so the bot learns nothing.
  const tooFast = typeof lead.started_at === "number" && Date.now() - lead.started_at < MIN_FILL_MS;
  if ((lead.website && lead.website.trim() !== "") || tooFast) {
    console.warn("[contact] dropped likely bot submission", { honeypot: Boolean(lead.website), tooFast });
    return Response.json({ ok: true });
  }

  const record = {
    name: lead.name,
    email: lead.email,
    company: lead.company,
    team_size: lead.team_size,
    message: lead.message,
    intent: lead.intent,
    page_url: lead.page_url,
    referrer: lead.referrer,
    utm_source: lead.utm_source,
    utm_medium: lead.utm_medium,
    utm_campaign: lead.utm_campaign,
    utm_term: lead.utm_term,
    utm_content: lead.utm_content,
    user_agent: req.headers.get("user-agent")?.slice(0, 500) ?? null,
    ip_address: getClientIp(req),
  };

  // 1. Store
  const supabase = createServiceClient();
  let leadId: string | null = null;
  if (supabase) {
    const { data, error } = await supabase.from("marketing_leads").insert(record).select("id").single();
    if (error) {
      console.error("[contact] marketing_leads insert failed:", error.code, error.message);
    } else {
      leadId = (data as { id: string } | null)?.id ?? null;
    }
  } else {
    console.error("[contact] service client not configured — lead not stored");
  }

  // 2. Notify owner + 3. auto-reply (only if a sender is configured)
  let notified = false;
  if (emailSenderConfigured()) {
    const owner = ownerEmail(lead, leadId);
    const [ownerRes, replyRes] = await Promise.all([
      sendEmail({ to: notifyAddress(), subject: owner.subject, html: owner.html, replyTo: lead.email }),
      sendEmail({ to: lead.email, ...autoReplyEmail() }),
    ]);
    notified = ownerRes.ok;
    if (!ownerRes.ok) console.error("[contact] owner notification failed:", ownerRes.error);
    if (!replyRes.ok) console.warn("[contact] auto-reply failed:", replyRes.error);
    if (notified && leadId && supabase) {
      await supabase.from("marketing_leads").update({ notified_at: new Date().toISOString() }).eq("id", leadId);
    }
  } else {
    console.warn("[contact] RESEND_API_KEY not set — owner notification and auto-reply skipped");
  }

  // Last-resort record: if the lead is not in the DB, keep it in the server log.
  if (!leadId) {
    console.error("[contact] LEAD NOT STORED — full lead follows", JSON.stringify(record));
  }

  if (!leadId && !notified) {
    // Nobody will see this lead unless they read logs; tell the visitor honestly.
    return Response.json({ error: GENERIC_ERROR }, { status: 503 });
  }

  return Response.json({
    ok: true,
    message: "Thanks — your message is with our team. We'll reply within one business day.",
  });
}
