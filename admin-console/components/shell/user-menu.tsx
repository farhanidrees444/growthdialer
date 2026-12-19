'use client';

import Link from 'next/link';
import { ChevronDown, LogOut, ShieldCheck } from 'lucide-react';
import { Popover } from '@/components/kit';
import { signOut } from '@/lib/auth/actions';

export function UserMenu({ email, expiresAt }: { email: string; expiresAt: number }) {
  const initial = email.slice(0, 1).toUpperCase();
  return (
    <Popover
      label="Account"
      triggerClassName="inline-flex h-8 items-center gap-2 rounded-md border border-line bg-raised pl-1 pr-2 text-[12.5px] text-muted hover:border-line-strong hover:text-fg"
      trigger={
        <>
          <span className="grid h-6 w-6 place-items-center rounded-[5px] bg-accent font-display text-[12px] font-semibold text-white">{initial}</span>
          <span className="hidden max-w-[12rem] truncate md:inline">{email}</span>
          <ChevronDown className="h-3.5 w-3.5" aria-hidden />
        </>
      }
    >
      <div className="w-60">
        <p className="truncate px-2 pt-1 text-[12.5px] font-medium text-fg">{email}</p>
        <p className="px-2 pb-2 text-[11.5px] text-subtle">
          Session ends {new Date(expiresAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
        </p>
        <Link href="/security" className="flex h-8 items-center gap-2 rounded-md px-2 text-[13px] text-muted hover:bg-hover hover:text-fg">
          <ShieldCheck className="h-4 w-4" aria-hidden /> Security
        </Link>
        <form action={signOut}>
          <button type="submit" className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-[13px] text-muted hover:bg-hover hover:text-bad">
            <LogOut className="h-4 w-4" aria-hidden /> Sign out
          </button>
        </form>
      </div>
    </Popover>
  );
}
