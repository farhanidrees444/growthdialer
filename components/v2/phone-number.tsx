'use client';

import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { useFlash } from '@/components/v2/flash';
import { countryName, phoneInfo } from '@/lib/v2/phone-info';

/** The flag of a country, from its two-letter code. */
export function Flag({ code, width = 20 }: { code: string | null; width?: number }) {
  if (!code) return null;
  const name = countryName(code);
  // Small static files: loaded once, then cached. next/image adds nothing for an SVG this size.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/flags/${code}.svg`} alt={name} title={name} width={width} height={Math.round((width * 2) / 3)} className="flag" loading="lazy" />;
}

/** A phone number as people write it, with the flag of its country. `copy` adds a copy button. */
export function PhoneNumber({ value, copy, flagWidth = 20, className = '' }: { value: string | null | undefined; copy?: boolean; flagWidth?: number; className?: string }) {
  if (!value) return null;
  const info = phoneInfo(value);
  return (
    <span className={`phone num ${className}`}>
      <Flag code={info.country} width={flagWidth} />
      <span className="phone-text">{info.text}</span>
      {copy && <CopyNumber value={value} />}
    </span>
  );
}

function CopyNumber({ value }: { value: string }) {
  const [copied, flash] = useFlash();
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); flash(); } catch { toast.error('Your browser did not allow copying.'); }
  };
  return (
    <button type="button" className="copy-btn" aria-label={copied ? 'Copied' : 'Copy number'} title={copied ? 'Copied' : 'Copy number'} onClick={(e) => { e.stopPropagation(); void copy(); }}>
      {copied ? <Check size={14} color="var(--ok)" aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
    </button>
  );
}
