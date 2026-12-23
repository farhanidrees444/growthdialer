import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';

// Every page is per-request: the session check, the nonce CSP and live data
// must never be prerendered at build time.
export const dynamic = 'force-dynamic';

// Fonts are files in app/fonts, so a build never depends on a font download.
const inter = localFont({ src: './fonts/inter.woff2', variable: '--font-inter', weight: '100 900', display: 'swap' });
const jetbrains = localFont({ src: './fonts/jetbrains-mono.woff2', variable: '--font-jetbrains', weight: '100 800', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Founder Console', template: '%s · Founder Console' },
  description: 'Private.',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  icons: { icon: '/mark.svg' },
  referrer: 'no-referrer',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0b0b0c',
  colorScheme: 'light',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrains.variable}`}>
      <body className="min-h-dvh bg-canvas text-fg antialiased">{children}</body>
    </html>
  );
}
