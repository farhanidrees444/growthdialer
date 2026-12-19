'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Lock, Mail, Loader2, CheckCircle2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { BrandLogo } from '@/components/ui/brand-logo';

const inputClass =
  'w-full rounded-xl border border-white/10 bg-white/[0.04] py-3 pl-10 pr-3.5 text-sm text-white placeholder:text-zinc-600 outline-none transition focus:border-[#6A5AF0]/70 focus:ring-2 focus:ring-[#6A5AF0]/30';
const buttonClass =
  'flex w-full items-center justify-center gap-2 rounded-xl bg-[#6A5AF0] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#5A49E6] disabled:cursor-not-allowed disabled:opacity-60';

function Shell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0A0A0C] px-4 py-16">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <BrandLogo size="md" showText href="/" />
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-6 shadow-2xl">
          <h1 className="text-lg font-semibold text-white">{title}</h1>
          <p className="mt-1 text-sm text-zinc-400">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>
        <p className="mt-6 text-center text-sm text-zinc-500">
          <Link href="/login" className="text-zinc-300 hover:text-white">
            Back to log in
          </Link>
        </p>
      </div>
    </main>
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
      const supabase = createClient();
      await supabase.auth.resetPasswordForEmail(value, {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent('/reset-password')}`,
      });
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
        <div className="flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>Open the link in the email on this device to choose a new password. It expires after one hour.</span>
        </div>
      </Shell>
    );
  }

  return (
    <Shell title="Reset your password" subtitle="Enter the email you sign in with and we'll send you a reset link.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="email" className="mb-2 block text-xs font-medium text-zinc-400">
            Email
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600" aria-hidden />
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
              placeholder="you@company.com"
              required
            />
          </div>
        </div>
        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} className={buttonClass}>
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
      const home = window.location.hostname.startsWith('admin.') ? '/' : '/dashboard';
      setTimeout(() => router.replace(home), 1500);
    } catch {
      setError('We could not update your password. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <Shell title="Password updated" subtitle="You're signed in. Taking you to your dashboard…">
        <div className="flex items-center gap-3 text-sm text-emerald-300">
          <CheckCircle2 className="h-4 w-4" aria-hidden /> New password saved.
        </div>
      </Shell>
    );
  }

  return (
    <Shell title="Choose a new password" subtitle="At least 10 characters. Use a password you don't use anywhere else.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {[
          { id: 'new-password', label: 'New password', value: password, set: setPassword },
          { id: 'confirm-password', label: 'Confirm new password', value: confirm, set: setConfirm },
        ].map((f) => (
          <div key={f.id}>
            <label htmlFor={f.id} className="mb-2 block text-xs font-medium text-zinc-400">
              {f.label}
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600" aria-hidden />
              <input
                id={f.id}
                type="password"
                autoComplete="new-password"
                value={f.value}
                onChange={(e) => f.set(e.target.value)}
                className={inputClass}
                required
              />
            </div>
          </div>
        ))}
        {error && (
          <p role="alert" className="text-sm text-red-400">
            {error}{' '}
            {error.includes('expired') && (
              <Link href="/forgot-password" className="underline">
                Send a new link
              </Link>
            )}
          </p>
        )}
        <button type="submit" disabled={busy} className={buttonClass}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          Save new password
        </button>
      </form>
    </Shell>
  );
}
