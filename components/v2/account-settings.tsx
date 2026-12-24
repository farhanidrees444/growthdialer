'use client';

import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import type { User } from '@supabase/supabase-js';
import { Pop } from '@/components/v2/controls';
import { PictureEditor } from '@/components/v2/picture-editor';
import { SetPart, SetRow } from '@/components/v2/set';
import { Avatar } from '@/components/v2/ui';
import { createClient } from '@/lib/supabase/client';
import { MIN_PASSWORD, googlePicture, ownName, passwordProblem, pictureOf, waysIn } from '@/lib/v2/person';

const codeOf = (error: unknown) => (error as { code?: string } | null)?.code;

/** Change the password, or add one to an account that was made with Google. */
function PasswordForm({ user, had, onDone }: { user: User; had: boolean; onDone: () => void }) {
  const [now, setNow] = useState('');
  const [next, setNext] = useState('');
  const [code, setCode] = useState('');
  const [asksCode, setAsksCode] = useState(false);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const email = user.email ?? '';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (next.length < MIN_PASSWORD) { setError(`Use at least ${MIN_PASSWORD} characters.`); return; }
    setBusy(true); setError('');
    try {
      const { auth } = createClient();
      // Someone at an open computer must not be able to take the account over.
      if (had && !asksCode) {
        const { error: wrong } = await auth.signInWithPassword({ email, password: now });
        if (wrong) { setError(passwordProblem(codeOf(wrong))); return; }
      }
      const { error: failed } = await auth.updateUser({ password: next, data: { password_set: true }, ...(asksCode ? { nonce: code.trim() } : {}) });
      if (codeOf(failed) === 'reauthentication_needed') {
        const { error: unsent } = await auth.reauthenticate();
        if (unsent) { setError(passwordProblem(codeOf(unsent))); return; }
        setAsksCode(true);
        return;
      }
      if (failed) { setError(passwordProblem(codeOf(failed))); return; }
      await auth.signOut({ scope: 'others' }).catch(() => undefined);
      toast(had ? 'Your password is changed' : 'Your password is saved', { description: 'Other devices were signed out.' });
      onDone();
    } catch {
      setError(passwordProblem(undefined));
    } finally {
      setBusy(false);
    }
  };
  const forgot = async () => {
    setSent(true);
    await createClient().auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent('/reset-password')}` }).catch(() => undefined);
  };

  return (
    <form className="dnc-form" onSubmit={(e) => void submit(e)}>
      <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
      {had && !asksCode && (
        <>
          <label htmlFor="pw-now">Current password</label>
          <input id="pw-now" type={show ? 'text' : 'password'} autoComplete="current-password" className="field" value={now} onChange={(e) => setNow(e.target.value)} required />
        </>
      )}
      <label htmlFor="pw-next">{had ? 'New password' : 'Password'}</label>
      <div className="pw-field">
        <input id="pw-next" type={show ? 'text' : 'password'} autoComplete="new-password" className="field" value={next} onChange={(e) => setNext(e.target.value)} aria-describedby="pw-help" required />
        <button type="button" className="btn btn-icon36 btn-ghost" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow((v) => !v)}>{show ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}</button>
      </div>
      <span id="pw-help" className="mute">{next.length >= MIN_PASSWORD ? 'Good length.' : `At least ${MIN_PASSWORD} characters. A few words in a row work well.`}</span>
      {asksCode && (
        <>
          <label htmlFor="pw-code">The code we sent to {email}</label>
          <input id="pw-code" inputMode="numeric" autoComplete="one-time-code" className="field num" value={code} onChange={(e) => setCode(e.target.value)} required />
        </>
      )}
      {error && <p role="alert" className="m-0 text-[var(--bad)]">{error}</p>}
      <button type="submit" className="btn btn-primary" disabled={busy || !next || (had && !asksCode && !now) || (asksCode && !code.trim())}>{busy ? 'Saving…' : had ? 'Change password' : 'Save password'}</button>
      {had && !asksCode && (sent ? <span className="mute" role="status">If you do not see our email in a few minutes, look in your spam folder.</span> : <button type="button" className="link self-start" onClick={() => void forgot()}>I forgot my password</button>)}
    </form>
  );
}

/** Settings: who you are, and how you get in. */
export function AccountSettings({ user, flash, children }: { user: User | null; flash: () => void; children: React.ReactNode }) {
  const [editing, setEditing] = useState(false);
  const [changing, setChanging] = useState(false);
  const [leaving, setLeaving] = useState<'' | 'busy' | 'done'>('');
  const name = ownName(user), picture = pictureOf(user), google = googlePicture(user), ways = waysIn(user);

  const putPicture = async (own: string | null): Promise<string | null> => {
    const { error } = await createClient().auth.updateUser({ data: { own_picture: own } });
    if (error) return 'We could not save your picture. Try again.';
    flash();
    return null;
  };
  const upload = async (blob: Blob): Promise<string | null> => {
    try {
      const res = await fetch('/api/v2/me/picture', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': blob.type }, body: blob });
      const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !json.url) return json.error ?? 'We could not save your picture. Try again.';
      return await putPicture(json.url);
    } catch {
      return 'We could not save your picture. Check your connection and try again.';
    }
  };
  /** Google's picture again when there is one, otherwise initials. */
  const drop = async (own: string | null) => {
    const problem = await putPicture(own);
    if (problem) { toast.error(problem); return; }
    void fetch('/api/v2/me/picture', { method: 'DELETE', credentials: 'same-origin' }).catch(() => undefined);
  };
  const signOutOthers = async () => {
    setLeaving('busy');
    const { error } = await createClient().auth.signOut({ scope: 'others' });
    if (error) { setLeaving(''); toast.error('We could not sign out your other devices. Try again.'); return; }
    setLeaving('done');
  };

  return (
    <>
      <SetPart title="You" text="What your team sees.">
        <SetRow id="picture" title="Picture" text={picture ? (picture === google ? 'From your Google account.' : 'Your own picture.') : 'Your initials show until you add one.'}>
          <div className="flex items-center gap-3">
            <Avatar name={name || user?.email} src={picture} size={48} />
            <Pop label={picture ? 'Change your picture' : 'Add a picture'} width={300} triggerClass="btn btn-40" trigger={picture ? 'Change' : 'Add a picture'} open={editing} onOpenChange={setEditing}>
              {editing ? <PictureEditor onSave={upload} onClose={() => setEditing(false)} /> : null}
            </Pop>
            {picture && <button type="button" className="btn btn-40 btn-ghost" onClick={() => void drop('')}>Remove</button>}
            {google && picture !== google && <button type="button" className="btn btn-40 btn-ghost" onClick={() => void drop(null)}>Use my Google picture</button>}
          </div>
        </SetRow>
        {children}
      </SetPart>
      <SetPart title="Signing in" text="How you get into your account.">
        <SetRow id="email" title="Email" text={ways.google ? (ways.password ? 'You sign in with Google, or with this email and your password.' : 'You sign in with Google.') : 'You sign in with this email and your password.'}><span className="mute min-w-0 break-all">{user?.email}</span></SetRow>
        <SetRow id="password" title="Password" text={ways.password ? 'Changing it signs out your other devices.' : 'Add one to sign in without Google too.'}>
          <Pop label={ways.password ? 'Change your password' : 'Add a password'} width={340} triggerClass="btn btn-40" trigger={ways.password ? 'Change password' : 'Add a password'} open={changing} onOpenChange={setChanging} focusId={ways.password ? 'pw-now' : 'pw-next'} disabled={!user}>
            {changing && user ? <PasswordForm user={user} had={ways.password} onDone={() => setChanging(false)} /> : null}
          </Pop>
        </SetRow>
        <SetRow id="devices" title="Other devices" text={leaving === 'done' ? 'Only this browser is signed in now.' : 'Left yourself signed in somewhere, or lost a laptop? Sign out everywhere but here.'}>
          {leaving === 'done' ? <span className="mute">Signed out</span> : <button type="button" className="btn btn-40" disabled={leaving === 'busy' || !user} onClick={() => void signOutOthers()}>{leaving === 'busy' ? 'One moment…' : 'Sign out the others'}</button>}
        </SetRow>
        <SetRow id="close" title="Delete your account" text="Your leads, calls, and recordings are deleted for good, your numbers are given back, and your plan ends. Write to us from this email address and we do it for you.">
          <a className="btn btn-40 no-underline" href={`mailto:hello@growthdialer.com?subject=${encodeURIComponent('Delete my account')}&body=${encodeURIComponent(`Please delete my GrowthDialer account ${user?.email ?? ''}.`)}`}>Write to us</a>
        </SetRow>
      </SetPart>
    </>
  );
}
