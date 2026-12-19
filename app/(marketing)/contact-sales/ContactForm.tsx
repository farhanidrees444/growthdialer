'use client';

import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2, Check } from 'lucide-react';
import { readAttribution } from '@/lib/marketing/attribution';
const EASE_OUT = [0.16, 1, 0.3, 1] as const;

const inputClass =
  'w-full rounded-xl border border-zinc-950/[0.10] bg-white px-4 py-3 text-sm text-zinc-950 placeholder:text-zinc-400 outline-none transition focus:border-[#7C3AED]/50 focus:ring-2 focus:ring-[#7C3AED]/20';

type FieldErrors = Partial<Record<'name' | 'email' | 'company' | 'message', string[]>>;

const HIDDEN_FIELDS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'referrer',
  'page_url',
] as const;

export function ContactForm() {
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  const startedAt = useRef<number>(0);

  // Fill hidden attribution fields after mount (browser-only values).
  useEffect(() => {
    startedAt.current = Date.now();
    const form = formRef.current;
    if (!form) return;
    const a = readAttribution();
    const values: Record<(typeof HIDDEN_FIELDS)[number], string> = {
      utm_source: a.utm_source ?? '',
      utm_medium: a.utm_medium ?? '',
      utm_campaign: a.utm_campaign ?? '',
      utm_term: a.utm_term ?? '',
      utm_content: a.utm_content ?? '',
      referrer: a.referrer ?? '',
      page_url: window.location.href.slice(0, 2000),
    };
    for (const k of HIDDEN_FIELDS) {
      const input = form.elements.namedItem(k);
      if (input instanceof HTMLInputElement) input.value = values[k];
    }
    if (new URLSearchParams(window.location.search).get('intent') === 'demo') {
      const demo = form.querySelector<HTMLInputElement>('input[name="intent"][value="demo"]');
      if (demo) demo.checked = true;
    }
  }, []);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setLoading(true);
    setError(null);
    setFieldErrors({});
    const fd = new FormData(form);
    const str = (k: string) => String(fd.get(k) ?? '');
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: str('name'),
          email: str('email'),
          company: str('company'),
          team_size: str('team_size'),
          message: str('message'),
          intent: str('intent') === 'demo' ? 'demo' : 'sales',
          website: str('website'),
          started_at: startedAt.current || undefined,
          ...Object.fromEntries(HIDDEN_FIELDS.map((k) => [k, str(k)])),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
        fields?: FieldErrors;
      };
      setLoading(false);
      if (res.ok) {
        setDone(data.message ?? "Thanks — we'll be in touch within one business day.");
        form.reset();
      } else if (res.status === 400 && data.fields) {
        setFieldErrors(data.fields);
        setError('Please check the fields above.');
      } else if (res.status === 429) {
        setError('You have sent a few messages already. Please wait a minute and try again.');
      } else {
        setError(
          data.error ?? 'Something went wrong on our side. Please try again, or email hello@growthdialer.com.',
        );
      }
    } catch {
      setLoading(false);
      setError('We could not reach the server. Check your connection and try again.');
    }
  }

  const fieldError = (k: keyof FieldErrors) =>
    fieldErrors[k]?.[0] ? (
      <p id={`${k}-error`} className="mt-1 text-xs text-red-600">
        {fieldErrors[k]?.[0]}
      </p>
    ) : null;

  if (done) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: EASE_OUT }}
        className="relative overflow-hidden rounded-2xl border border-emerald-600/20 bg-emerald-50 p-8 text-center"
      >
        <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-700">
          <Check className="h-5 w-5" />
        </span>
        <p className="text-[15px] text-zinc-800">{done}</p>
      </motion.div>
    );
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="pm-card relative overflow-hidden p-6 sm:p-8">
      <div className="space-y-4">
        <div>
          <label htmlFor="name" className="mb-1.5 block text-xs font-medium text-zinc-600">Name</label>
          <input id="name" name="name" required minLength={2} maxLength={200} autoComplete="name" aria-invalid={!!fieldErrors.name} aria-describedby={fieldErrors.name ? 'name-error' : undefined} className={inputClass} placeholder="Your name" />
          {fieldError('name')}
        </div>
        <div>
          <label htmlFor="email" className="mb-1.5 block text-xs font-medium text-zinc-600">Work email</label>
          <input id="email" name="email" type="email" required maxLength={320} autoComplete="email" aria-invalid={!!fieldErrors.email} aria-describedby={fieldErrors.email ? 'email-error' : undefined} className={inputClass} placeholder="you@company.com" />
          {fieldError('email')}
        </div>
        <div>
          <label htmlFor="company" className="mb-1.5 block text-xs font-medium text-zinc-600">Company</label>
          <input id="company" name="company" required maxLength={200} autoComplete="organization" aria-invalid={!!fieldErrors.company} aria-describedby={fieldErrors.company ? 'company-error' : undefined} className={inputClass} placeholder="Your company" />
          {fieldError('company')}
        </div>
        <div>
          <label htmlFor="team_size" className="mb-1.5 block text-xs font-medium text-zinc-600">Team size <span className="text-zinc-400">(optional)</span></label>
          <select id="team_size" name="team_size" defaultValue="" className={inputClass}>
            <option value="">Select</option>
            <option value="1">Just me</option>
            <option value="2-5">2–5 reps</option>
            <option value="6-20">6–20 reps</option>
            <option value="21-50">21–50 reps</option>
            <option value="50+">More than 50 reps</option>
          </select>
        </div>
        <fieldset>
          <legend className="mb-1.5 block text-xs font-medium text-zinc-600">What would you like?</legend>
          <div className="flex gap-2">
            {([
              ['sales', 'Talk to sales'],
              ['demo', 'A walkthrough'],
            ] as const).map(([value, label]) => (
              <label
                key={value}
                className="flex-1 cursor-pointer rounded-xl border border-zinc-950/[0.10] px-3 py-2 text-center text-sm text-zinc-600 transition has-[:checked]:border-[#7C3AED]/50 has-[:checked]:bg-[#7C3AED]/5 has-[:checked]:text-zinc-950 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#7C3AED]/20"
              >
                <input
                  type="radio"
                  name="intent"
                  value={value}
                  defaultChecked={value === 'sales'}
                  className="sr-only"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="message" className="mb-1.5 block text-xs font-medium text-zinc-600">How can we help?</label>
          <textarea id="message" name="message" rows={4} required minLength={10} maxLength={5000} aria-invalid={!!fieldErrors.message} aria-describedby={fieldErrors.message ? 'message-error' : undefined} className={`${inputClass} resize-none`} placeholder="Tell us about your team and what you're looking for." />
          {fieldError('message')}
        </div>
        {/* Honeypot: hidden from people and screen readers; bots fill it. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label htmlFor="website">Leave this field empty</label>
          <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
        </div>
        {HIDDEN_FIELDS.map((k) => (
          <input key={k} type="hidden" name={k} defaultValue="" />
        ))}
        {error && (
          <p className="text-sm text-red-600" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={loading}
          className="pm-btn pm-btn-primary w-full justify-center disabled:opacity-60"
        >
          {loading ? <><Loader2 className="h-4 w-4 animate-spin" /><span className="sr-only">Sending…</span></> : 'Send message'}
        </button>
      </div>
    </form>
  );
}
