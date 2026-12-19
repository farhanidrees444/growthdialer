import Image from 'next/image';
import type { ReactNode } from 'react';

/** Centered card for sign-in, setup and recovery. No links to the product. */
export function AuthFrame({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="auth-glow relative flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-[400px]">
        <div className="mb-7 flex flex-col items-center text-center">
          <Image src="/mark.svg" alt="" width={44} height={44} priority className="rounded-[11px] shadow-[0_8px_32px_-8px_rgb(106_90_240/0.6)]" />
          <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.22em] text-subtle">GrowthDialer · Founder console</p>
          <h1 className="mt-2 font-display text-[24px] font-semibold tracking-[-0.02em]">{title}</h1>
          {subtitle && <p className="mt-1.5 text-[13px] text-muted">{subtitle}</p>}
        </div>
        <div className="rounded-xl border border-line-strong bg-panel/90 p-6 shadow-pop backdrop-blur">{children}</div>
        {footer && <div className="mt-5 text-center text-[12.5px] text-subtle">{footer}</div>}
      </div>
    </main>
  );
}
