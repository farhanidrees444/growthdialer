/** The emails about someone's own account: confirm it, get back in. Sent by us, in our name, with links to our own app. */
import { escapeHtml, sendEmail, type SendEmailResult } from '@/lib/email/send';

interface Letter { subject: string; title: string; text: string; button: string; link: string; foot: string }

/** The email itself. Everything a person typed is escaped before it gets here. */
export function letterHtml(l: Letter): string {
  return `<div style="background:#f4f4f7;padding:32px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#16161d">
<table role="presentation" align="center" width="100%" style="max-width:480px;background:#ffffff;border-radius:12px" cellpadding="0" cellspacing="0"><tr><td style="padding:32px">
<p style="margin:0 0 20px;font-size:17px;font-weight:700">GrowthDialer</p>
<p style="margin:0 0 12px;font-size:20px;line-height:28px;font-weight:600">${l.title}</p>
<p style="margin:0 0 24px;font-size:15px;line-height:23px;color:#45454f">${l.text}</p>
<a href="${escapeHtml(l.link)}" style="display:inline-block;background:#5a49e6;color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:12px 22px;border-radius:8px">${l.button}</a>
<p style="margin:24px 0 0;font-size:13px;line-height:20px;color:#6b6b78">${l.foot}</p>
</td></tr></table></div>`;
}

const send = (to: string, l: Letter, plain: string): Promise<SendEmailResult> => sendEmail({ to, subject: l.subject, html: letterHtml(l), text: `${plain}\n\n${l.link}` });

export const sendConfirmEmail = (to: string, link: string) => send(to, {
  subject: 'Confirm your email for GrowthDialer', title: 'Confirm your email', button: 'Confirm my email', link,
  text: 'One click and your free trial starts: 7 days to call from the browser, no card needed.', foot: 'If you did not sign up for GrowthDialer, you can ignore this email.',
}, 'Confirm your email to start your GrowthDialer trial. If you did not sign up, ignore this email.');

export const sendResetEmail = (to: string, link: string) => send(to, {
  subject: 'Reset your GrowthDialer password', title: 'Choose a new password', button: 'Reset my password', link,
  text: 'Someone asked to reset the password for this email. The link works once and expires after an hour.', foot: 'If it was not you, ignore this email. Your password stays the same.',
}, 'Reset your GrowthDialer password. The link works once and expires after an hour. If it was not you, ignore this email.');

export const sendAlreadyEmail = (to: string, link: string) => send(to, {
  subject: 'You already have a GrowthDialer account', title: 'You already have an account', button: 'Sign in', link,
  text: 'Someone tried to sign up with this email, and it already has an account. Sign in, or choose “Forgot password” there.', foot: 'If it was not you, there is nothing to do.',
}, 'This email already has a GrowthDialer account. Sign in here:');
