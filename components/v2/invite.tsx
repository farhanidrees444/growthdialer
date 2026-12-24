'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { useNav } from '@/components/v2/nav-context';
import { ROLE_TEXT, ROLE_WORD, type InviteRole } from '@/lib/v2/team';

export interface NewLink { link: string; email: string; emailed: boolean }

export async function sendTeam(method: 'POST' | 'PATCH', body: unknown): Promise<{ ok: boolean; error?: string; code?: string; back?: number; stuck?: boolean } & Partial<NewLink>> {
  try {
    const res = await fetch('/api/v2/team', { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
    return res.ok ? { ...json, ok: true } : { ok: false, error: json.error ?? 'That did not work. Try again.', code: json.code };
  } catch { return { ok: false, error: 'No connection. Check your internet and try again.' }; }
}

/** The link of an invitation, to send by hand. It is shown once; a new one can always be made. */
export function LinkReady({ made, onDone }: { made: NewLink; onDone?: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(made.link); setCopied(true); toast('Link copied'); }
    catch { toast.error('Select the link and copy it by hand.'); }
  };
  return (
    <div className="invite" role="status">
      <h3>{made.emailed ? 'Invitation sent' : 'Send them this link'}</h3>
      <p className="mute">{made.emailed ? `We emailed ${made.email}. You can also send the link yourself.` : `Copy it and send it to ${made.email}.`} It works for 7 days, only with that email address.</p>
      <div className="link-row"><input className="field" readOnly aria-label="Invitation link" value={made.link} onFocus={(e) => e.currentTarget.select()} /><button type="button" className="btn btn-primary" onClick={() => void copy()}>{copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}{copied ? 'Copied' : 'Copy'}</button></div>
      {onDone && <button type="button" className="btn" onClick={onDone}>Invite someone else</button>}
    </div>
  );
}

export function InviteForm({ onMade }: { onMade: () => void }) {
  const { me } = useNav();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<InviteRole>('rep');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [made, setMade] = useState<NewLink | null>(null);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    const r = await sendTeam('POST', { email, role });
    setBusy(false);
    if (!r.ok || !r.link) { setError(r.error ?? 'That did not work. Try again.'); return; }
    setMade({ link: r.link, email: r.email ?? email, emailed: r.emailed === true }); setEmail('');
    onMade();
  };
  if (made) return <LinkReady made={made} onDone={() => setMade(null)} />;
  return (
    <form className="invite" onSubmit={(e) => void send(e)}>
      <h3>Invite someone</h3>
      <label className="formrow">Their work email<input id="invite-email" className="field" type="email" required autoComplete="off" value={email} placeholder="name@company.com" onChange={(e) => { setEmail(e.target.value); setError(''); }} /></label>
      <fieldset className="choices">
        <legend>What they may do</legend>
        {(['rep', 'manager'] as const).filter((x) => x === 'rep' || me?.role !== 'manager').map((x) => (
          <label key={x} className="choice"><input type="radio" name="invite-role" checked={role === x} onChange={() => setRole(x)} /><div><b>{ROLE_WORD[x]}</b><span>{ROLE_TEXT[x]}</span></div></label>
        ))}
      </fieldset>
      {error && <div role="alert" className="text-[13px] text-[var(--bad)]">{error}</div>}
      <button type="submit" className="btn btn-lg btn-primary" disabled={busy || !email.trim()}>{busy ? 'Inviting…' : 'Invite'}</button>
    </form>
  );
}
