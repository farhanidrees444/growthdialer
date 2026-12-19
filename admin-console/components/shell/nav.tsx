'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { activeMenu, NAV_MENUS } from '@/lib/logic/sections';
import { cn } from '@/lib/cn';

/**
 * The black section bar. Items with sub-pages open a dropdown on hover or
 * keyboard focus (CSS only, so it works before hydration). Scrolls
 * sideways on small screens.
 */
export function SectionNav({ badges = {} }: { badges?: Record<string, number> }) {
  const active = activeMenu(usePathname());
  return (
    <nav aria-label="Sections" className="nav-scroll overflow-x-auto lg:overflow-visible">
      <ul className="flex min-w-max items-stretch">
        {NAV_MENUS.map((m) => {
          const on = active === m.label;
          const badge = badges[m.label] ?? 0;
          return (
            <li key={m.label} className="group relative">
              <Link
                href={m.href}
                aria-current={on ? 'page' : undefined}
                className={cn(
                  'flex h-9 items-center gap-1 whitespace-nowrap border-b-2 px-3 text-[12.5px] font-medium transition-colors',
                  on ? 'border-accent text-white' : 'border-transparent text-bar-muted hover:text-white',
                )}
              >
                {m.label}
                {badge > 0 && (
                  <span className="ml-0.5 rounded-full bg-accent px-1.5 text-[10.5px] font-semibold leading-4 text-white tnum">{badge}</span>
                )}
                {m.items && <ChevronDown className="h-3 w-3 opacity-60" aria-hidden />}
              </Link>
              {m.items && (
                <div className="invisible absolute left-0 top-full z-50 min-w-[210px] pt-1 opacity-0 transition-opacity group-focus-within:visible group-focus-within:opacity-100 lg:group-hover:visible lg:group-hover:opacity-100">
                  <ul className="rounded-md border border-line bg-panel py-1 shadow-pop">
                    {m.items.map((it) => (
                      <li key={it.href}>
                        <Link href={it.href} className="block whitespace-nowrap px-3 py-1.5 text-[12.5px] text-fg hover:bg-accent-soft hover:text-accent-text">
                          {it.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
