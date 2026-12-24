'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { AuthAside, AuthFrame } from '@/components/auth/AuthFrame';

function Shell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <AuthFrame aside={<AuthAside title="Your list is ready when you are." />}>
      <h1>{title}</h1>
      <p className="auth-sub">{subtitle}</p>
      {children}
      <p className="auth-switch"><Link href="/login">Back to sign in</Link></p>
    </AuthFrame>
  );
}

/** Step 1: ask for the email and send a reset link. Never says whether the account exists. */
export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const value = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: value }) });
      if (!res.ok) throw new Error(String(res.status));
      setSent(true);
    } catch {
      setError('We could not send the email right now. Please try again in a minute.');
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <Shell title="Check your email" subtitle="If an account exists for that address, a reset link is on its way.">
        <div className="auth-done" role="status">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>Open the link in the email on this device to choose a new password. It expires after one hour.</span>
        </div>
      </Shell>
    );
  }

  return (
    <Shell title="Reset your password" subtitle="Enter the email you sign in with and we'll send you a reset link.">
      <form onSubmit={submit} className="auth-form" noValidate>
        <div className="auth-field">
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        {error && (
          <p role="alert" className="auth-error">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className="auth-btn">
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          Send reset link
        </button>
      </form>
    </Shell>
  );
}

/** Step 2: the reset link signs the user in, then they choose a new password here. */
export function ResetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 10) {
      setError('Use at least 10 characters.');
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setError('This reset link has expired. Request a new one.');
        return;
      }
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError('We could not update your password. Request a new reset link and try again.');
        return;
      }
      setDone(true);
      setTimeout(() => router.replace('/v2'), 1500);
    } catch {
      setError('We could not update your password. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <Shell title="Password updated" subtitle="You're signed in. Taking you to your dashboard…">
        <div className="auth-done" role="status">
          <CheckCircle2 className="h-4 w-4" aria-hidden /> New password saved.
        </div>
      </Shell>
    );
  }

  return (
    <Shell title="Choose a new password" subtitle="At least 10 characters. Use a password you don't use anywhere else.">
      <form onSubmit={submit} className="auth-form" noValidate>
        {[
          { id: 'new-password', label: 'New password', value: password, set: setPassword },
          { id: 'confirm-password', label: 'Confirm new password', value: confirm, set: setConfirm },
        ].map((f) => (
          <div key={f.id} className="auth-field">
            <label htmlFor={f.id}>{f.label}</label>
            <input id={f.id} type="password" autoComplete="new-password" value={f.value} onChange={(e) => f.set(e.target.value)} required />
          </div>
        ))}
        {error && (
          <p role="alert" className="auth-error">
            {error}{' '}
            {error.includes('expired') && (
              <Link href="/forgot-password">
                Send a new link
              </Link>
            )}
          </p>
        )}
        <button type="submit" disabled={busy} className="auth-btn">
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          Save new password
        </button>
      </form>
    </Shell>
  );
}
