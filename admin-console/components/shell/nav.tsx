'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bell,
  BookOpen,
  FileText,
  Filter,
  Gauge,
  Inbox,
  LayoutDashboard,
  Megaphone,
  Rocket,
  Send,
  Settings2,
  ShieldCheck,
  Sprout,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { activeSection, SECTION_GROUPS, SECTIONS } from '@/lib/logic/sections';
import { cn } from '@/lib/cn';

const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard,
  Gauge,
  Users,
  Rocket,
  Filter,
  Inbox,
  FileText,
  Megaphone,
  Send,
  BookOpen,
  Bell,
  Sprout,
  Settings2,
  ShieldCheck,
};

/** Desktop sidebar navigation, grouped. */
export function SideNav() {
  const active = activeSection(usePathname());
  return (
    <nav aria-label="Sections" className="space-y-5">
      {SECTION_GROUPS.map((group) => (
        <div key={group}>
          <p className="px-2.5 pb-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-subtle/80">{group}</p>
          <ul className="space-y-px">
            {SECTIONS.filter((s) => s.group === group).map((s) => {
              const Icon = ICONS[s.icon] ?? LayoutDashboard;
              const on = active === s.href;
              return (
                <li key={s.href}>
                  <Link
                    href={s.href}
                    aria-current={on ? 'page' : undefined}
                    className={cn(
                      'group relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors',
                      on ? 'bg-raised text-fg' : 'text-muted hover:bg-hover hover:text-fg',
                    )}
                  >
                    {on && <span aria-hidden className="absolute inset-y-1.5 left-0 w-[2px] rounded-full bg-accent" />}
                    <Icon className={cn('h-[15px] w-[15px] shrink-0', on ? 'text-accent-text' : 'text-subtle group-hover:text-muted')} aria-hidden />
                    <span className="truncate">{s.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Mobile: one scrollable row of sections. */
export function MobileNav() {
  const active = activeSection(usePathname());
  return (
    <nav aria-label="Sections" className="-mx-4 overflow-x-auto px-4 lg:hidden">
      <ul className="flex gap-1 pb-1">
        {SECTIONS.map((s) => (
          <li key={s.href}>
            <Link
              href={s.href}
              aria-current={active === s.href ? 'page' : undefined}
              className={cn(
                'inline-flex h-7 items-center whitespace-nowrap rounded-full border px-2.5 text-[12px]',
                active === s.href ? 'border-accent-line bg-accent-soft text-fg' : 'border-line text-muted',
              )}
            >
              {s.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
