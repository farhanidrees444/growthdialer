'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { btn } from '@/components/ui';
import { cn } from '@/lib/cn';

export function CopyButton({ text, label = 'Copy draft' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={cn(btn.base, btn.ghost, btn.sm)}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          setDone(false);
        }
      }}
    >
      {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
      {done ? 'Copied' : label}
    </button>
  );
}
