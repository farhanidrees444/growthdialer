'use client';

import { useEffect, useState } from 'react';
import { safeReturnPath } from '@/lib/auth/return-path';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { trackSignup } from '@/lib/analytics/client';
import { TRIAL_DAYS, TRIAL_MINUTES } from '@/lib/v2/trial';
import { AuthAside, AuthFrame } from '@/components/auth/AuthFrame';

type Mode = 'login' | 'signup';

function checkoutNext() {
  if (typeof window === 'undefined') return '/v2';
  const next = new URLSearchParams(window.location.search).get('next');
  return safeReturnPath(next);
}

const GoogleIcon = () => (
  <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" aria-hidden>
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

function getPasswordStrength(password: string) {
  if (password.length >= 12 && /[A-Z]/.test(password) && /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password)) {
    return { level: 3, label: 'Strong' };
  }
  if (password.length >= 10 && /[A-Z]/.test(password) && /[0-9]/.test(password)) {
    return { level: 2, label: 'Good' };
  }
  if (password.length >= 8) return { level: 1, label: 'Fair' };
  return { level: 0, label: 'Weak' };
}

const IN_TRIAL = [
  'The power dialer: one call ends, the next one starts',
  `${TRIAL_MINUTES} minutes of calls to the US and Canada`,
  'A GrowthDialer number to call from, so nothing to buy first',
  'Leads, results and reports',
];

export function AuthExperience({ initialMode }: { initialMode: Mode }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);

  const [again, setAgain] = useState<string | null>(null);
  // Back from a link that was already used, or from a sign-in that did not finish.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const said = q.get('note') === 'confirm-link' ? 'That link was already used or is too old. If you confirmed your email, sign in here.'
      : q.get('note') === 'reset-link' ? 'That link was already used or is too old. Choose “Forgot password” to get a new one.'
        : q.has('error') ? 'That sign-in did not finish. Please try again.' : null;
    if (said) queueMicrotask(() => setError(said));
  }, []);

  const isSignup = mode === 'signup';
  const strength = getPasswordStrength(password);

  function switchMode(next: Mode) {
    if (next === mode) return;
    setMode(next);
    setError(null);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `${next === 'login' ? '/login' : '/signup'}${window.location.search}`);
    }
  }

  function handleGoogle() {
    setError(null);
    setLoading(true);
    window.location.assign(`/auth/google?next=${encodeURIComponent(checkoutNext())}`);
  }

  /** Also used by "Send it again". */
  async function signUp(): Promise<boolean> {
    const res = await fetch('/api/auth/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, name, next: checkoutNext() }) });
    const data = (await res.json().catch(() => ({}))) as { sent?: boolean; id?: string | null; error?: string };
    if (!res.ok || !data.sent) { setError(data.error ?? 'We could not create your account. Try again in a minute.'); return false; }
    if (data.id && !checkEmail) trackSignup(data.id, 'email');
    setCheckEmail(true);
    return true;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    setLoading(true);

    try {
      if (!isSignup) {
        const supabase = createClient();
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) setError(error.message);
        else router.push(checkoutNext());
      } else {
        await signUp();
      }
    } catch {
      setError('An unexpected error occurred');
    } finally {
      setLoading(false);
    }
  }

  if (checkEmail) {
    return (
      <AuthFrame aside={<AuthAside title="One click left." />}>
        <h1>Check your email</h1>
        <p className="auth-sub">We sent a link to <b>{email}</b>. Open it to finish your account.</p>
        <p className="auth-status" role="status">{error ?? again ?? 'Not there? Look in spam, or send it again.'}</p>
        <button
          type="button"
          disabled={loading}
          onClick={async () => {
            setLoading(true); setError(null); setAgain(null);
            try { if (await signUp()) setAgain('We sent it again.'); } catch { setError('We could not send it. Check your connection.'); } finally { setLoading(false); }
          }}
          className="auth-btn"
        >
          {loading ? 'Sending…' : 'Send it again'}
        </button>
        <button type="button" onClick={() => { setCheckEmail(false); setMode('login'); }} className="auth-btn" data-kind="quiet">Back to sign in</button>
      </AuthFrame>
    );
  }

  return (
    <AuthFrame aside={isSignup ? <AuthAside title="Call someone on your list today." points={IN_TRIAL} /> : <AuthAside title="Your list is ready when you are." />}>
      <h1>{isSignup ? 'Start your free trial' : 'Welcome back'}</h1>
      <p className="auth-sub">
        {isSignup ? `${TRIAL_DAYS} days, ${TRIAL_MINUTES} minutes of calls, no credit card.` : 'Sign in to open your workspace.'}
      </p>

      <button type="button" onClick={handleGoogle} disabled={loading} className="auth-btn" data-kind="google"><GoogleIcon />Continue with Google</button>
      <p className="auth-or">or with email</p>

      <form onSubmit={handleSubmit} className="auth-form">
        {isSignup && (
          <div className="auth-field">
            <label htmlFor="name">Your name</label>
            <input id="name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
        )}
        <div className="auth-field">
          <label htmlFor="email">{isSignup ? 'Work email' : 'Email'}</label>
          <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="auth-field">
          <div className="auth-label">
            <label htmlFor="password">Password</label>
            {!isSignup && <Link href="/forgot-password">Forgot password?</Link>}
          </div>
          <div className="auth-secret">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={isSignup ? 8 : undefined}
              maxLength={isSignup ? 72 : undefined}
              aria-describedby={isSignup ? 'password-help' : undefined}
            />
            <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
              {showPassword ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
            </button>
          </div>
          {isSignup && (
            <p id="password-help" className="auth-help">
              {password ? <><i data-level={strength.level} aria-hidden="true" />{strength.label}{password.length < 8 && ', use at least 8 characters'}</> : 'At least 8 characters'}
            </p>
          )}
        </div>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button type="submit" disabled={loading} className="auth-btn">
          {loading ? <><Loader2 size={18} className="animate-spin" aria-hidden /><span className="sr-only">Please wait</span></> : isSignup ? 'Create account' : 'Sign in'}
        </button>
      </form>

      <p className="auth-terms">
        {isSignup ? 'By creating an account, with Google or email,' : 'If you are new, continuing with Google creates an account and'} you agree to the <Link href="https://growthdialer.com/terms">Terms</Link> and <Link href="https://growthdialer.com/privacy">Privacy Policy</Link>.
      </p>
      <p className="auth-switch">
        {isSignup ? 'Already have an account?' : 'New here?'}{' '}
        <button type="button" onClick={() => switchMode(isSignup ? 'login' : 'signup')}>{isSignup ? 'Sign in' : 'Start free trial'}</button>
      </p>
    </AuthFrame>
  );
}
