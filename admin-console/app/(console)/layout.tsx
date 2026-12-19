import { Suspense } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { requireSession } from '@/lib/auth/session';
import { readEnv } from '@/lib/env';
import { MobileNav, SideNav } from '@/components/shell/nav';
import { GlobalSearch } from '@/components/shell/search';
import { UserMenu } from '@/components/shell/user-menu';
import { ShellStrips, ShellStripsSkeleton } from '@/components/shell/strips';
import { Toaster } from '@/components/kit';

/**
 * The Founder Console shell: sidebar, top bar (search + account), and the
 * founder strips. The session is checked here and again in every page,
 * server action and route handler.
 */
export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const productUrl = readEnv('PRODUCT_URL') ?? 'https://growthdialer.com';

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-[232px] shrink-0 flex-col border-r border-line bg-sunken lg:flex">
        <Link href="/overview" className="flex h-14 items-center gap-2.5 border-b border-line px-4">
          <Image src="/mark.svg" alt="" width={26} height={26} priority />
          <div className="leading-tight">
            <p className="font-display text-[14px] font-semibold tracking-[-0.01em]">GrowthDialer</p>
            <p className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-subtle">Founder console</p>
          </div>
        </Link>
        <div className="flex-1 overflow-y-auto px-2.5 py-4">
          <SideNav />
        </div>
        <div className="border-t border-line p-3">
          <a
            href={productUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="flex h-8 items-center justify-between rounded-md px-2.5 text-[12.5px] text-muted hover:bg-hover hover:text-fg"
          >
            Open product <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
          </a>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 border-b border-line bg-canvas/85 backdrop-blur-md">
          <div className="flex h-14 items-center gap-3 px-4 lg:px-6">
            <Link href="/overview" className="lg:hidden" aria-label="Overview">
              <Image src="/mark.svg" alt="" width={24} height={24} />
            </Link>
            <div className="min-w-0 flex-1">
              <GlobalSearch />
            </div>
            <UserMenu email={session.email} expiresAt={session.expiresAt} />
          </div>
          <div className="px-4 pb-2 lg:hidden">
            <MobileNav />
          </div>
        </header>
        <Suspense fallback={<ShellStripsSkeleton />}>
          <ShellStrips />
        </Suspense>
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 lg:px-6">{children}</main>
      </div>
      <Toaster />
    </div>
  );
}
