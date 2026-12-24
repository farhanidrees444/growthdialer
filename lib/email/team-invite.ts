/** The email that asks someone into a team. Plain and short, so it is read and not filtered. */
import { escapeHtml, sendEmail, type SendEmailResult } from '@/lib/email/send';
import { INVITE_DAYS, type InviteRole } from '@/lib/v2/team';

export async function sendTeamInvite(p: { to: string; from: string; fromEmail: string; role: InviteRole; link: string }): Promise<SendEmailResult> {
  const from = escapeHtml(p.from), what = p.role === 'manager' ? 'as a manager' : 'to make calls together';
  return sendEmail({
    to: p.to, replyTo: p.fromEmail || undefined,
    subject: `${p.from.replace(/[\r\n]+/g, ' ')} invited you to their calling team`,
    text: `${p.from} invited you to their team on GrowthDialer ${what}.\n\nJoin here: ${p.link}\n\nThe link works for ${INVITE_DAYS} days and only for ${p.to}. If you did not expect this, you can ignore it.`,
    html: `<div style="background:#f4f4f7;padding:32px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#16161d">
<table role="presentation" align="center" width="100%" style="max-width:480px;background:#ffffff;border-radius:12px" cellpadding="0" cellspacing="0"><tr><td style="padding:32px">
<p style="margin:0 0 20px;font-size:17px;font-weight:700">GrowthDialer</p>
<p style="margin:0 0 12px;font-size:20px;line-height:28px;font-weight:600">${from} invited you to their team</p>
<p style="margin:0 0 24px;font-size:15px;line-height:23px;color:#45454f">Join ${what}. You get your own list of people to call, and ${from} sees how your calls go.</p>
<a href="${p.link}" style="display:inline-block;background:#5b45e6;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 22px;border-radius:8px">Join the team</a>
<p style="margin:24px 0 0;font-size:13px;line-height:20px;color:#6b6b78">The link works for ${INVITE_DAYS} days and only for ${escapeHtml(p.to)}. If you did not expect this, you can ignore it.</p>
</td></tr></table></div>`,
  });
}
