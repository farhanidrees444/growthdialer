'use client';

import { usePathname } from 'next/navigation';
import { Toaster } from 'sonner';

/**
 * Short messages. In the app they are a small white line at the bottom, out of the way of the work,
 * and only for things that can be undone or went wrong. What is saved shows where it was changed.
 */
export function AppToaster() {
  const pathname = usePathname() ?? '';
  if (pathname === '/v2' || pathname.startsWith('/v2/') || pathname.startsWith('/join/')) {
    return <Toaster theme="light" position="bottom-center" offset={26} mobileOffset={{ bottom: 84 }} gap={8} visibleToasts={2} duration={3500} className="gd-toasts" />;
  }
  return <Toaster theme="dark" position="top-center" richColors closeButton />;
}
