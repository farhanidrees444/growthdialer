'use client';

import { Phone, Zap, ArrowRight } from 'lucide-react';
import { useRouter } from 'next/navigation';

interface ActiveDialerPreviewProps {
  leadsInQueue: number;
}

export default function ActiveDialerPreview({ leadsInQueue }: ActiveDialerPreviewProps) {
  const router = useRouter();

  return (
    <div className="relative flex min-h-[320px] flex-col items-center justify-center overflow-hidden rounded-2xl border border-gd-line bg-[oklch(0.07_0.006_285)] p-8">
      {/* Ambient glow */}
      <div className="pointer-events-none absolute inset-0 [background:radial-gradient(ellipse_60%_50%_at_50%_100%,oklch(0.5_0.2_145_/_0.08),transparent)]" />

      {/* Status badge */}
      <div className="absolute left-4 top-4 flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-gd-fg-subtle">
        <Zap className="h-3 w-3 text-gd-success animate-pulse" />
        Voice engine ready
      </div>

      {/* Center content */}
      <div className="relative flex flex-col items-center gap-5 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-gd-line bg-[oklch(0.05_0.015_286)] shadow-inner shadow-gd-2">
          <Phone className="h-8 w-8 text-gd-fg-subtle" />
        </div>

        <div>
          <h3 className="text-xl font-semibold text-white">Ready to Call</h3>
          <p className="mt-1 text-sm text-gd-fg-muted">
            {leadsInQueue > 0
              ? `${leadsInQueue} lead${leadsInQueue !== 1 ? 's' : ''} in queue · Start when ready`
              : 'Import leads to begin calling'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => router.push('/dialer')}
          className="flex items-center gap-2 rounded-xl border border-gd-success/30 bg-gd-success-soft px-8 py-3 text-sm font-bold uppercase tracking-wider text-gd-success shadow-gd-2 transition-all duration-300 hover:border-gd-success/30 hover:bg-gd-success-soft hover:shadow-gd-2"
        >
          Start Calling
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
