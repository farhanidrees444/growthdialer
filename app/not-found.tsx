import type { Metadata } from 'next';
import '@/app/(marketing)/home.css';
import '@/components/marketing/site/site.css';
import { Footer, Navbar } from '@/components/marketing/v2/Chrome';
import { NotFoundContent } from '@/components/marketing/NotFoundContent';

export const metadata: Metadata = {
  title: 'Page not found',
  description: 'The page you requested does not exist. Return to GrowthDialer home or start free.',
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <div className="theme-marketing gd-home marketing-site">
      <Navbar tone="onBrand" />
      <main><NotFoundContent /></main>
      <Footer />
    </div>
  );
}
