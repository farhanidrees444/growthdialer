'use client';

import { useState } from 'react';
import { useFormStatus } from 'react-dom';
import { Copy, Eye, EyeOff, Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { btn, inputCls, labelCls } from '@/components/ui';

export function Field({
  label,
  name,
  type = 'text',
  autoComplete,
  placeholder,
  defaultValue,
  readOnly,
  inputMode,
  maxLength,
  hint,
  autoFocus,
  required = true,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  placeholder?: string;
  defaultValue?: string;
  readOnly?: boolean;
  inputMode?: 'numeric' | 'text' | 'email';
  maxLength?: number;
  hint?: string;
  autoFocus?: boolean;
  required?: boolean;
}) {
  const [show, setShow] = useState(false);
  const isPassword = type === 'password';
  return (
    <label className="block space-y-1.5">
      <span className={labelCls}>{label}</span>
      <span className="relative block">
        <input
          name={name}
          type={isPassword && show ? 'text' : type}
          autoComplete={autoComplete}
          placeholder={placeholder}
          defaultValue={defaultValue}
          readOnly={readOnly}
          inputMode={inputMode}
          maxLength={maxLength}
          required={required}
          autoFocus={autoFocus}
          spellCheck={false}
          autoCapitalize="none"
          className={cn(inputCls.replace('h-9 ', 'h-10 '), isPassword && 'pr-10', readOnly && 'text-muted', inputMode === 'numeric' && 'font-mono tracking-[0.3em]')}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            className="absolute inset-y-0 right-0 grid w-10 place-items-center text-subtle hover:text-fg"
            aria-label={show ? 'Hide password' : 'Show password'}
          >
            {show ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
          </button>
        )}
      </span>
      {hint && <span className="block text-[11.5px] text-subtle">{hint}</span>}
    </label>
  );
}

export function Submit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={cn(btn.base, btn.primary, 'h-10 w-full text-[14px]')}>
      {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function FormMessage({ error, notice }: { error?: string; notice?: string }) {
  if (!error && !notice) return null;
  return (
    <p
      role={error ? 'alert' : 'status'}
      className={cn(
        'rounded-md border px-3 py-2 text-[12.5px]',
        error ? 'border-bad/30 bg-bad-soft text-bad' : 'border-ok/25 bg-ok-soft text-ok',
      )}
    >
      {error ?? notice}
    </p>
  );
}

/** QR + manual secret for an authenticator app. */
export function TotpEnroll({ qr, secret }: { qr: string; secret: string }) {
  const grouped = secret.replace(/(.{4})/g, '$1 ').trim();
  return (
    <div className="space-y-3">
      <div className="mx-auto w-fit rounded-lg border border-line bg-white p-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- data: URL QR code */}
        <img src={qr} alt="QR code for your authenticator app" width={200} height={200} />
      </div>
      <div className="rounded-md border border-line bg-sunken px-3 py-2">
        <p className="text-[11px] text-subtle">Can’t scan? Enter this key:</p>
        <div className="flex items-center justify-between gap-2">
          <code className="break-all font-mono text-[12.5px] text-fg">{grouped}</code>
          <CopyButton text={secret} />
        </div>
      </div>
    </div>
  );
}

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          /* clipboard blocked */
        }
      }}
      className={cn(btn.base, btn.secondary, btn.sm, 'shrink-0')}
    >
      <Copy className="h-3.5 w-3.5" aria-hidden />
      {done ? 'Copied' : label}
    </button>
  );
}

/** Recovery codes, shown exactly once. */
export function RecoveryCodes({ codes }: { codes: string[] }) {
  const text = codes.join('\n');
  return (
    <div className="space-y-3">
      <ol className="grid grid-cols-2 gap-1.5 rounded-lg border border-accent-line bg-accent-soft p-3 font-mono text-[13px] tracking-wider">
        {codes.map((c, i) => (
          <li key={c} className="flex gap-2">
            <span className="w-4 text-right text-subtle">{i + 1}</span>
            {c}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <CopyButton text={text} label="Copy all" />
        <a
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(`GrowthDialer Founder Console recovery codes\nEach works once.\n\n${text}\n`)}`}
          download="growthdialer-console-recovery-codes.txt"
          className={cn(btn.base, btn.secondary, btn.sm)}
        >
          Download .txt
        </a>
      </div>
      <p className="text-[12px] text-warn">Save these in your password manager now. They will not be shown again.</p>
    </div>
  );
}
