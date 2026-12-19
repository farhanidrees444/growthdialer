import { Suspense } from 'react';
import Link from 'next/link';
import { LogOut, ShieldCheck } from 'lucide-react';
import { requireSession } from '@/lib/auth/session';
import { signOut } from '@/lib/auth/actions';
import { countWaiting } from '@/lib/data/agents';
import { SectionNav } from '@/components/shell/nav';
import { GlobalSearch } from '@/components/shell/search';
import { ShellStrips, ShellStripsSkeleton } from '@/components/shell/strips';
import { AddReminderButton } from '@/components/reminders';
import { Toaster } from '@/components/kit';
import { LiveRefresh } from '@/components/shell/live';

/**
 * The Founder Console shell, top to bottom (no sidebar):
 * status strip, alert pills, blue money band, red next-up bar (ShellStrips,
 * streamed), then the black header row and the black section nav (sticky).
 * The session is checked here and again in every page, server action and
 * route handler.
 */
export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const waiting = await countWaiting();

  return (
    <div className="flex min-h-dvh flex-col">
      <Suspense fallback={<ShellStripsSkeleton />}>
        <ShellStrips />
      </Suspense>

      <header className="sticky top-0 z-40 bg-bar text-bar-fg shadow-[0_1px_0_rgb(0_0_0/0.4)]">
        <div className="flex h-11 items-center gap-3 border-b border-bar-line px-4 lg:px-6">
          <Link href="/overview" className="shrink-0 text-[14px] font-semibold tracking-[-0.01em] text-white">
            GrowthDialer Admin
          </Link>
          <AddReminderButton compact label="Add reminder" className="!h-7 shrink-0" />
          <div className="min-w-0 flex-1">
            <GlobalSearch />
          </div>
          <LiveRefresh />
          <span className="hidden max-w-[14rem] truncate text-[11.5px] text-bar-muted xl:inline" title={`Session ends ${new Date(session.expiresAt).toUTCString()}`}>
            {session.email}
          </span>
          <Link href="/security" aria-label="Security" title="Security" className="grid h-7 w-7 place-items-center rounded-md text-bar-muted hover:bg-white/10 hover:text-white">
            <ShieldCheck className="h-4 w-4" aria-hidden />
          </Link>
          <form action={signOut}>
            <button type="submit" className="inline-flex h-7 items-center gap-1.5 rounded-md border border-bar-line px-2.5 text-[12px] font-medium text-bar-fg hover:bg-white/10">
              <LogOut className="h-3.5 w-3.5" aria-hidden />
              Logout
            </button>
          </form>
        </div>
        <div className="bg-bar-2 px-2 lg:px-4">
          <SectionNav badges={waiting ? { 'AI Team': waiting } : {}} />
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-5 lg:px-6">{children}</main>
      <Toaster />
    </div>
  );
}
