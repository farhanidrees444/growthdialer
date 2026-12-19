import Image from 'next/image';
import type { ReactNode } from 'react';

/** Plain centered card for sign-in, setup and recovery. No product styling, no links to the product. */
export function AuthFrame({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-[380px]">
        <div className="mb-5 flex items-center justify-center gap-2 text-[12px] text-subtle">
          <Image src="/mark.svg" alt="" width={18} height={18} priority className="rounded-[4px] grayscale" />
          <span className="font-medium text-muted">Founder Console</span>
          <span aria-hidden>·</span>
          <span>private</span>
        </div>
        <div className="rounded-lg border border-line bg-panel shadow-panel">
          <div className="border-b border-line px-6 pb-4 pt-5">
            <h1 className="text-[17px] font-semibold tracking-[-0.01em] text-fg">{title}</h1>
            {subtitle && <p className="mt-1 text-[12.5px] text-muted">{subtitle}</p>}
          </div>
          <div className="px-6 py-5">{children}</div>
        </div>
        {footer && <div className="mt-4 text-center text-[12px] text-subtle">{footer}</div>}
      </div>
    </main>
  );
}
