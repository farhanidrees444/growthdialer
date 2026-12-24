'use client';

import { useEffect, useState } from 'react';
import { safeReturnPath } from '@/lib/auth/return-path';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Loader2,
  Eye,
  EyeOff,
  Check,
  ArrowRight,
  Mail,
  Lock,
  User,
  Building2,
  Shield,
  PhoneCall,
  Sparkles,
  Users,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { trackSignup } from '@/lib/analytics/client';
import { LiveWaveform } from '@/components/marketing/live-floor/LiveWaveform';
import { BrandLogo } from '@/components/ui/brand-logo';
import { Grain } from '@/components/marketing/live-floor/Grain';
import { EASE_OUT } from '@/components/marketing/live-floor/motion';
import { cn } from '@/lib/utils';

type Mode = 'login' | 'signup';

function checkoutNext() {
  if (typeof window === 'undefined') return '/v2';
  const next = new URLSearchParams(window.location.search).get('next');
  return safeReturnPath(next);
}

const APP_ORIGIN = 'https://app.growthdialer.com';
function authCallbackUrl(): string {
  if (typeof window !== 'undefined') {
    const h = window.location.hostname;
    if (h === 'localhost' || h === '127.0.0.1' || /^growthdialer-[a-z0-9-]+-growthdialers-projects-1864ecf9\.vercel\.app$/.test(h)) return `${window.location.origin}/auth/callback?next=${encodeURIComponent(checkoutNext())}`;
  }
  return `${APP_ORIGIN}/auth/callback?next=${encodeURIComponent(checkoutNext())}`;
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
    return { level: 3, label: 'Strong', color: '#10b981' };
  }
  if (password.length >= 10 && /[A-Z]/.test(password) && /[0-9]/.test(password)) {
    return { level: 2, label: 'Good', color: '#f59e0b' };
  }
  if (password.length >= 8) return { level: 1, label: 'Fair', color: '#f97316' };
  return { level: 0, label: 'Weak', color: '#ef4444' };
}

const inputClass = 'auth-input';

function AuthMesh() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgba(139,92,246,0.18),transparent)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_40%_at_100%_50%,rgba(6,182,212,0.12),transparent)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_50%_30%_at_0%_80%,rgba(16,185,129,0.08),transparent)]" />
      <div className="absolute -left-[15%] top-[8%] h-[520px] w-[520px] rounded-full bg-[#7C3AED]/[0.14] blur-[100px]" />
      <div className="absolute -right-[10%] bottom-[5%] h-[440px] w-[440px] rounded-full bg-[#06B6D4]/[0.10] blur-[90px]" />
      <div
        className="auth-mesh-grid absolute inset-0 opacity-[0.35]"
        style={{
          maskImage: 'radial-gradient(ellipse 70% 60% at 50% 40%, black, transparent)',
        }}
      />
    </div>
  );
}

const BENTO = [
  { icon: PhoneCall, label: 'Power dial', desc: 'Queue, parallel & local presence', color: '#06B6D4' },
  { icon: Sparkles, label: 'AI intelligence', desc: 'Summaries & sentiment after every call', color: '#A78BFA' },
  { icon: Users, label: 'Team workspaces', desc: 'Shared leads, roles and reports', color: '#34D399' },
] as const;

export function AuthExperience({ initialMode }: { initialMode: Mode }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agree, setAgree] = useState(false);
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

  async function handleGoogle() {
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: authCallbackUrl() },
      });
      if (error) throw error;
    } catch {
      setError('Google sign-in is unavailable right now. Please try email sign-in or retry.');
    } finally {
      setLoading(false);
    }
  }

  /** Also used by "Send it again". */
  async function signUp(): Promise<boolean> {
    const res = await fetch('/api/auth/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, name, company, next: checkoutNext() }) });
    const data = (await res.json().catch(() => ({}))) as { sent?: boolean; id?: string | null; error?: string };
    if (!res.ok || !data.sent) { setError(data.error ?? 'We could not create your account. Try again in a minute.'); return false; }
    if (data.id && !checkEmail) trackSignup(data.id, 'email');
    setCheckEmail(true);
    return true;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (isSignup && !agree) {
      setError('Please agree to the Terms of Service and Privacy Policy');
      return;
    }
    setLoading(true);

    try {
      const supabase = createClient();
      if (!isSignup) {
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
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-5">
        <AuthMesh />
        <Grain />
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.55, ease: EASE_OUT }}
          className="auth-card relative z-10 w-full max-w-[420px] rounded-3xl p-10 text-center"
        >
          <span className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl border border-[#06B6D4]/25 bg-gradient-to-br from-[#06B6D4]/20 to-[#8B5CF6]/10 text-[#06B6D4] shadow-[0_0_40px_rgba(6,182,212,0.15)]">
            <Check className="h-7 w-7" strokeWidth={2.5} />
          </span>
          <h2 className="font-display text-2xl font-semibold tracking-tight">Check your email</h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">
            We sent a confirmation link to{' '}
            <span className="font-medium text-[var(--auth-fg)]">{email}</span>. Click it to finish setting up
            your account.
          </p>
          <p className="mt-4 text-sm text-zinc-400" role="status">
            {error ?? again ?? 'Not there? Look in spam, or send it again.'}
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={async () => {
              setLoading(true); setError(null); setAgain(null);
              try { if (await signUp()) setAgain('We sent it again.'); } catch { setError('We could not send it. Check your connection.'); } finally { setLoading(false); }
            }}
            className="mt-3 block w-full text-sm font-medium text-[#A78BFA] hover:underline"
          >
            {loading ? 'Sending…' : 'Send it again'}
          </button>
          <button
            type="button"
            onClick={() => {
              setCheckEmail(false);
              setMode('login');
            }}
            className="mt-8 inline-flex items-center gap-2 rounded-xl border border-[var(--auth-surface-border)] bg-[var(--auth-pill-bg)] px-5 py-2.5 text-sm font-medium text-zinc-300 transition hover:border-[var(--auth-card-border)] hover:bg-[var(--auth-surface-bg)] hover:text-[var(--auth-fg)]"
          >
            Back to sign in
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-hidden">
      <AuthMesh />
      <Grain />

      <div className="relative z-10 grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
        {/* ── Brand panel ── */}
        <div className="relative hidden flex-col justify-between border-r border-[var(--auth-surface-border)] p-10 xl:p-14 lg:flex">
          <BrandLogo href="https://growthdialer.com" showText size="auth" priority />

          <div className="max-w-lg">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE_OUT }}
            >
              <span className="mb-8 inline-flex items-center gap-2 rounded-full border border-[var(--auth-surface-border)] bg-[var(--auth-pill-bg)] py-1.5 pl-2 pr-4 text-[12px] text-zinc-400 backdrop-blur-xl">
                <span className="flex items-center gap-1.5 rounded-full bg-[#06B6D4]/10 px-2 py-0.5 font-medium text-[#06B6D4]">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#06B6D4] opacity-60" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#06B6D4]" />
                  </span>
                  Live platform
                </span>
                Built for outbound sales teams
              </span>

              <h1 className="font-display text-[clamp(2.25rem,3.8vw,3.35rem)] font-light leading-[1.04] tracking-tight">
                Close more deals
                <br />
                with{' '}
                <span className="auth-gradient-text font-medium">
                  every conversation
                </span>
                .
              </h1>
              <p className="mt-5 max-w-md text-[15px] leading-relaxed text-zinc-500">
                Record, transcribe, and analyze calls automatically — so your reps dial more and
                admin less.
              </p>
            </motion.div>

            <div className="mt-10 grid gap-3 sm:grid-cols-3">
              {BENTO.map((item, i) => {
                const Icon = item.icon;
                return (
                  <motion.div
                    key={item.label}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.15 + i * 0.08, duration: 0.5, ease: EASE_OUT }}
                    className="auth-surface rounded-2xl p-4"
                  >
                    <span
                      className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--auth-surface-border)]"
                      style={{ background: `${item.color}14`, color: item.color }}
                    >
                      <Icon className="h-4 w-4" strokeWidth={2} />
                    </span>
                    <p className="text-[13px] font-semibold text-zinc-200">{item.label}</p>
                    <p className="mt-1 text-[11px] leading-snug text-zinc-500">{item.desc}</p>
                  </motion.div>
                );
              })}
            </div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4, duration: 0.55, ease: EASE_OUT }}
              className="auth-surface mt-8 overflow-hidden rounded-2xl p-5"
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-semibold text-[#06B6D4]">
                  <span className="h-2 w-2 rounded-full bg-[#06B6D4] shadow-[0_0_8px_#06B6D4]" />
                  Call in progress
                </span>
                <span className="rounded-md border border-[var(--auth-surface-border)] bg-[var(--auth-chip-bg)] px-2 py-0.5 font-mono text-[11px] tabular-nums text-zinc-500">
                  01:42
                </span>
              </div>
              <LiveWaveform bars={56} height={52} barWidth={2.5} gap={2.5} />
              <div className="mt-4 flex items-center gap-3 border-t border-[var(--auth-surface-border)] pt-4">
                <div className="flex -space-x-2">
                  {['AR', 'JK', 'MS'].map((initials, idx) => (
                    <span
                      key={initials}
                      className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[var(--auth-bg)] text-[9px] font-bold text-white"
                      style={{
                        background: ['#8B5CF6', '#06B6D4', '#10B981'][idx],
                      }}
                    >
                      {initials}
                    </span>
                  ))}
                </div>
                <p className="text-[12px] text-zinc-500">
                  Sales teams use GrowthDialer to run their floor
                </p>
              </div>
            </motion.div>
          </div>

          <p className="text-[12px] text-zinc-600">© {new Date().getFullYear()} GrowthDialer</p>
        </div>

        {/* ── Form panel ── */}
        <div className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-8 lg:py-12">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: EASE_OUT }}
            className="w-full max-w-[420px]"
          >
            <BrandLogo
              href="https://growthdialer.com"
              showText
              size="auth"
              priority
              className="mb-8 lg:hidden"
            />

            <div className="auth-card relative overflow-hidden rounded-3xl p-7 sm:p-8">
              <div
                aria-hidden
                className="auth-topline pointer-events-none absolute inset-x-0 top-0 h-px"
              />

              {/* Mode tabs */}
              <div className="auth-tabs mb-7 flex rounded-xl p-1">
                {(['login', 'signup'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => switchMode(tab)}
                    data-active={mode === tab}
                    className="auth-tab-btn relative flex-1 rounded-lg py-2.5 text-sm font-medium"
                  >
                    {mode === tab && (
                      <motion.span
                        layoutId="auth-tab"
                        className="auth-tab-active absolute inset-0 rounded-lg"
                        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      />
                    )}
                    <span className="relative z-10">{tab === 'login' ? 'Sign in' : 'Sign up'}</span>
                  </button>
                ))}
              </div>

              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={mode}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.25, ease: EASE_OUT }}
                >
                  <h2 className="font-display text-[1.65rem] font-semibold tracking-tight">
                    {isSignup ? 'Create your account' : 'Welcome back'}
                  </h2>
                  <p className="mt-1.5 text-sm text-zinc-500">
                    {isSignup
                      ? 'Start free — no credit card required.'
                      : 'Sign in to open your workspace.'}
                  </p>
                </motion.div>
              </AnimatePresence>

              <button
                type="button"
                onClick={handleGoogle}
                disabled={loading}
                className="group mt-7 flex w-full items-center justify-center gap-3 rounded-xl border border-[var(--auth-google-border)] bg-white py-3.5 text-sm font-semibold text-[#1f1f1f] shadow-[0_1px_2px_rgba(0,0,0,0.12),0_8px_24px_-8px_rgba(0,0,0,0.35)] transition hover:bg-zinc-50 hover:shadow-[0_2px_4px_rgba(0,0,0,0.1),0_12px_32px_-8px_rgba(0,0,0,0.4)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--auth-bg)]"
              >
                <GoogleIcon />
                Continue with Google
              </button>

              <div className="relative my-6">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-[var(--auth-surface-border)]" />
                </div>
                <div className="relative flex justify-center">
                  <span className="bg-[var(--auth-divider-bg)] px-3 text-[11px] font-medium uppercase tracking-[0.18em] text-zinc-600">
                    or email
                  </span>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <AnimatePresence initial={false}>
                  {isSignup && (
                    <motion.div
                      key="signup-fields"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.35, ease: EASE_OUT }}
                      className="space-y-4 overflow-hidden"
                    >
                      <div>
                        <label htmlFor="name" className="mb-2 block text-xs font-medium text-zinc-400">
                          Full name
                        </label>
                        <div className="relative">
                          <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600" />
                          <input
                            id="name"
                            type="text"
                            autoComplete="name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            required={isSignup}
                            className={inputClass}
                            placeholder="Alex Rivera"
                          />
                        </div>
                      </div>
                      <div>
                        <label htmlFor="company" className="mb-2 block text-xs font-medium text-zinc-400">
                          Company <span className="text-zinc-600">(optional)</span>
                        </label>
                        <div className="relative">
                          <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600" />
                          <input
                            id="company"
                            type="text"
                            autoComplete="organization"
                            value={company}
                            onChange={(e) => setCompany(e.target.value)}
                            className={inputClass}
                            placeholder="Acme Corp"
                          />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div>
                  <label htmlFor="email" className="mb-2 block text-xs font-medium text-zinc-400">
                    Work email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600" />
                    <input
                      id="email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className={inputClass}
                      placeholder="you@company.com"
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label htmlFor="password" className="block text-xs font-medium text-zinc-400">
                      Password
                    </label>
                    {!isSignup && (
                      <Link href="/forgot-password" className="text-xs font-medium text-zinc-400 hover:text-white">
                        Forgot password?
                      </Link>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600" />
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isSignup ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={isSignup ? 8 : undefined}
                      className={cn(inputClass, 'pr-11')}
                      placeholder={isSignup ? 'At least 8 characters' : '••••••••'}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-zinc-500 transition-colors hover:text-zinc-300"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <AnimatePresence initial={false}>
                    {isSignup && password.length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.3, ease: EASE_OUT }}
                        className="overflow-hidden"
                      >
                        <div className="mt-2.5 flex gap-1">
                          {[0, 1, 2, 3].map((lvl) => (
                            <div
                              key={lvl}
                              className="auth-strength-track h-1 flex-1 rounded-full transition-colors"
                              style={{
                                background: lvl <= strength.level ? strength.color : undefined,
                              }}
                            />
                          ))}
                        </div>
                        <p className="mt-1.5 text-[11px] text-zinc-500">
                          Password strength: {strength.label}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <AnimatePresence initial={false}>
                  {isSignup && (
                    <motion.label
                      htmlFor="terms"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.3, ease: EASE_OUT }}
                      className="flex items-start gap-2.5 overflow-hidden text-[13px] leading-relaxed text-zinc-400"
                    >
                      <input
                        id="terms"
                        type="checkbox"
                        checked={agree}
                        onChange={(e) => setAgree(e.target.checked)}
                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--auth-input-border)] bg-[var(--auth-input-bg)] accent-[#8B5CF6]"
                      />
                      <span>
                        I agree to the{' '}
                        <Link
                          href="https://growthdialer.com/terms"
                          className="text-zinc-200 underline-offset-2 hover:underline"
                        >
                          Terms
                        </Link>{' '}
                        and{' '}
                        <Link
                          href="https://growthdialer.com/privacy"
                          className="text-zinc-200 underline-offset-2 hover:underline"
                        >
                          Privacy Policy
                        </Link>
                        .
                      </span>
                    </motion.label>
                  )}
                </AnimatePresence>

                {error && (
                  <p className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-sm text-red-300" role="alert">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="group relative mt-1 flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#7C3AED] to-[#6D28D9] py-3.5 text-sm font-semibold text-white shadow-[0_8px_32px_-8px_rgba(139,92,246,0.55),inset_0_1px_0_rgba(255,255,255,0.15)] transition hover:shadow-[0_12px_40px_-8px_rgba(139,92,246,0.65)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--auth-bg)] disabled:opacity-60"
                >
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full"
                  />
                  {loading ? (
                    <Loader2 className="relative h-4 w-4 animate-spin" />
                  ) : (
                    <>
                      <span className="relative">{isSignup ? 'Create account' : 'Sign in'}</span>
                      <ArrowRight className="relative h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </>
                  )}
                </button>
              </form>

              <p className="mt-6 text-center text-sm text-zinc-500">
                {isSignup ? 'Already have an account?' : "Don't have an account?"}{' '}
                <button
                  type="button"
                  onClick={() => switchMode(isSignup ? 'login' : 'signup')}
                  className="auth-accent-link font-semibold"
                >
                  {isSignup ? 'Sign in' : 'Start free'}
                </button>
              </p>
            </div>

            <div className="mt-6 flex items-center justify-center gap-2 text-[11px] text-zinc-600">
              <Shield className="h-3.5 w-3.5 text-zinc-500" />
              <span>Encrypted in transit · Workspace-isolated data</span>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
