"use client";

import './marketing-motion.css';
import { useEffect } from 'react';
import { ScrollProgress } from '@/components/marketing/v2/motion';
import { captureAttribution } from '@/lib/marketing/attribution';

/**
 * Marketing routes use native scroll for maximum speed (no Lenis smoothing).
 * Premium v2 chrome (Navbar, Footer) is composed per page.
 */
export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Remember landing UTMs / referrer so contact forms can attribute the lead.
  useEffect(() => {
    captureAttribution();
  }, []);

  return (
    <div className="marketing-site theme-marketing">
      <ScrollProgress />
      {children}
    </div>
  );
}
