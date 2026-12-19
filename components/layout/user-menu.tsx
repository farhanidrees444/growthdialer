'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Settings, LogOut, ChevronDown, Gauge } from 'lucide-react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { resetAnalytics } from '@/lib/analytics/client';
import { useSupabaseSession } from '@/lib/supabase/hooks';
import { useWorkspace } from '@/contexts/workspace-context';
import { ROLE_LABELS } from '@/lib/auth/permissions';
import { cn } from '@/lib/utils';

const ADMIN_CACHE_KEY = 'gd-admin-check';

/**
 * Whether the signed-in user is a platform admin. Asks the server once per
 * user per tab session (the admin list is server-only); non-admins get a 404
 * and never see the link.
 */
function usePlatformAdmin(userId: string | undefined): boolean {
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    if (!userId) {
      queueMicrotask(() => setIsAdmin(false));
      return;
    }
    let cancelled = false;
    try {
      const cached = window.sessionStorage.getItem(ADMIN_CACHE_KEY);
      if (cached === `${userId}:1` || cached === `${userId}:0`) {
        queueMicrotask(() => {
          if (!cancelled) setIsAdmin(cached.endsWith(':1'));
        });
        return () => {
          cancelled = true;
        };
      }
    } catch {
      /* storage unavailable */
    }
    fetch('/api/admin/whoami', { cache: 'no-store' })
      .then((res) => {
        if (cancelled) return;
        setIsAdmin(res.ok);
        try {
          window.sessionStorage.setItem(ADMIN_CACHE_KEY, `${userId}:${res.ok ? 1 : 0}`);
        } catch {
          /* ignore */
        }
      })
      .catch(() => {
        /* network error: leave the link hidden */
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);
  return isAdmin;
}

function getInitials(name: string | null | undefined): string {
  if (!name?.trim()) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

interface UserMenuProps {
  /** header = compact in top bar; sidebar = full-width footer profile */
  placement?: 'header' | 'sidebar';
  collapsed?: boolean;
  className?: string;
}

export function UserMenu({ placement = 'header', collapsed = false, className }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [coords, setCoords] = useState<{
    top?: number;
    right?: number;
    left?: number;
    width?: number;
    bottom?: number;
  }>({ top: 64, right: 16 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const session = useSupabaseSession();
  const { currentRole } = useWorkspace();

  const displayName = session?.user?.user_metadata?.full_name ?? session?.user?.email ?? 'User';
  const email = session?.user?.email ?? '';
  const roleLabel = currentRole ? ROLE_LABELS[currentRole] : 'Agent';
  const avatarInitials = getInitials(displayName);
  const isSidebar = placement === 'sidebar';
  const isAdmin = usePlatformAdmin(session?.user?.id);

  useEffect(() => setMounted(true), []);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = btnRef.current?.getBoundingClientRect();
      if (!r) return;
      if (isSidebar) {
        setCoords({
          bottom: window.innerHeight - r.top + 8,
          left: collapsed ? r.right + 8 : r.left,
        });
      } else {
        setCoords({ top: r.bottom + 8, right: window.innerWidth - r.right });
      }
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, isSidebar, collapsed]);

  async function handleSignOut() {
    setOpen(false);
    const supabase = createClient();
    await supabase.auth.signOut();
    resetAnalytics();
    window.location.href = '/login';
  }

  const dropdownStyle = isSidebar
    ? {
        position: 'fixed' as const,
        bottom: coords.bottom,
        left: coords.left,
      }
    : {
        position: 'fixed' as const,
        top: coords.top,
        right: coords.right,
      };

  return (
    <div className={cn('relative', isSidebar && 'w-full', className)}>
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="User menu"
        aria-expanded={open}
        className={cn(
          'transition-colors',
          isSidebar
            ? cn(
                'flex w-full items-center gap-2.5 rounded-gd-md border border-gd-line px-2.5 py-2 text-left hover:bg-gd-hover',
                collapsed && 'justify-center px-2',
              )
            : 'flex items-center gap-1 rounded-gd-md p-1 outline-none hover:bg-gd-hover focus-visible:shadow-[var(--gd-ring)]',
        )}
      >
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gd-accent-soft text-[11px] font-semibold text-gd-accent-text ring-1 ring-gd-accent-line">
          {avatarInitials}
        </div>
        {isSidebar && !collapsed && (
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-gd-fg">{displayName}</p>
            <p className="truncate text-[11px] text-gd-fg-subtle">{roleLabel}</p>
          </div>
        )}
        {!isSidebar && (
          <ChevronDown
            className={cn(
              'hidden h-3.5 w-3.5 text-gd-fg-subtle transition-transform duration-150 sm:block',
              open && 'rotate-180',
            )}
          />
        )}
        {isSidebar && !collapsed && (
          <ChevronDown
            className={cn('h-3.5 w-3.5 shrink-0 text-gd-fg-subtle transition-transform', open && 'rotate-180')}
          />
        )}
      </button>

      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && (
              <>
                <div className="fixed inset-0 z-[90]" aria-hidden onClick={() => setOpen(false)} />
                <motion.div
                  initial={{ opacity: 0, y: isSidebar ? 6 : -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: isSidebar ? 6 : -6, scale: 0.98 }}
                  transition={{ duration: 0.14 }}
                  style={dropdownStyle}
                  className={cn(
                    'z-[100] overflow-hidden rounded-gd-lg border border-gd-line-strong bg-gd-overlay shadow-gd-3',
                    isSidebar ? 'w-56' : 'w-64',
                  )}
                >
                  <div className="flex items-center gap-3 border-b border-gd-line p-3.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gd-accent-soft text-sm font-semibold text-gd-accent-text ring-1 ring-gd-accent-line">
                      {avatarInitials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-gd-fg">{displayName}</p>
                      <p className="truncate text-xs text-gd-fg-subtle">
                        {email && email !== displayName ? email : roleLabel}
                      </p>
                    </div>
                  </div>

                  <div className="p-1">
                    <Link
                      href="/settings"
                      onClick={() => setOpen(false)}
                      className="flex items-center gap-3 rounded-gd-md px-2.5 py-2 text-sm text-gd-fg-muted outline-none transition-colors hover:bg-gd-hover hover:text-gd-fg focus-visible:bg-gd-hover"
                    >
                      <Settings className="h-4 w-4 shrink-0" />
                      Settings
                    </Link>
                    {isAdmin && (
                      <Link
                        href="/admin"
                        onClick={() => setOpen(false)}
                        className="flex items-center gap-3 rounded-gd-md px-2.5 py-2 text-sm text-gd-fg-muted outline-none transition-colors hover:bg-gd-hover hover:text-gd-fg focus-visible:bg-gd-hover"
                      >
                        <Gauge className="h-4 w-4 shrink-0" />
                        Admin
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      className="flex w-full items-center gap-3 rounded-gd-md px-2.5 py-2 text-sm text-gd-danger outline-none transition-colors hover:bg-gd-danger-soft focus-visible:bg-gd-danger-soft"
                    >
                      <LogOut className="h-4 w-4 shrink-0" />
                      Sign out
                    </button>
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}
