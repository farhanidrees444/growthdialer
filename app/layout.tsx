import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PostHogProvider } from "@/components/PostHogProvider";
import { AppToaster } from "@/components/ui/app-toaster";
import { CookieConsent } from "@/components/CookieConsent";
import "./globals.css";
import { planOffersJsonLd } from "@/lib/marketing/plan-pricing";

// Fonts are files in app/fonts, so a build never depends on a font download.
const bricolage = localFont({
  src: "./fonts/bricolage-grotesque.woff2",
  variable: "--font-bricolage",
  weight: "200 800",
  display: "swap",
});

const dmSans = localFont({
  src: "./fonts/dm-sans.woff2",
  variable: "--font-dm-sans",
  weight: "100 1000",
  display: "swap",
});

const jetbrainsMono = localFont({
  src: "./fonts/jetbrains-mono.woff2",
  variable: "--font-jetbrains",
  weight: "100 800",
  display: "swap",
});

const inter = localFont({
  src: "./fonts/inter.woff2",
  variable: "--font-inter",
  weight: "100 900",
  display: "swap",
});

const hanken = localFont({
  src: "./fonts/hanken-grotesk.woff2",
  variable: "--font-hanken",
  weight: "100 900",
  display: "swap",
});

const SITE_URL = "https://growthdialer.com";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#08080A",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "GrowthDialer — AI Sales Dialer",
    template: "%s | GrowthDialer",
  },
  description:
    "GrowthDialer is a sales dialer that calls your list for you, writes the transcript and summary, and answers the calls you miss. 7-day free trial, no credit card.",
  keywords: [
    "AI sales dialer",
    "AI call summaries",
    "call recording software",
    "B2B dialer software",
    "parallel dialer",
    "AI receptionist",
    "sales calling platform",
  ],
  authors: [{ name: "GrowthDialer" }],
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: [
      { url: "/brand/mark.svg", type: "image/svg+xml" },
      { url: "/icon.png", type: "image/png", sizes: "512x512" },
      { url: "/brand/mark.png", type: "image/png", sizes: "1024x1024" },
    ],
    apple: [
      { url: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
    shortcut: "/icon.png",
  },
  openGraph: {
    title: "GrowthDialer — AI Sales Dialer",
    description: "Power and parallel dialing, call transcripts, AI summaries, and a receptionist for the calls you miss.",
    type: "website",
    siteName: "GrowthDialer",
    images: [
      {
        url: "https://growthdialer.com/og-image.png",
        width: 1200,
        height: 630,
        alt: "GrowthDialer — AI Sales Dialer",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "GrowthDialer — AI Sales Dialer",
    description: "Power and parallel dialing, call transcripts, AI summaries, and a receptionist for the calls you miss.",
    images: ["https://growthdialer.com/og-image.png"],
  },
};

/** Real JSON-LD (a <script>, not a meta tag); offers come from the billing catalog. */
const softwareApplicationSchema = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "name": "GrowthDialer",
  "description": "Sales dialer with power and parallel dialing, call recording, transcripts, AI summaries, and an AI Receptionist.",
  "url": "https://growthdialer.com",
  "applicationCategory": "BusinessApplication",
  "operatingSystem": "Web",
  "offers": planOffersJsonLd(),
  "publisher": {
    "@type": "Organization",
    "name": "GrowthDialer",
    "url": "https://growthdialer.com",
    "logo": {
      "@type": "ImageObject",
      "url": "https://growthdialer.com/logo.png",
    },
    "sameAs": [
      "https://twitter.com/growthdialer",
      "https://www.linkedin.com/company/growth-dialer",
    ],
  },
};

const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "name": "GrowthDialer",
  "url": "https://growthdialer.com",
  "logo": "https://growthdialer.com/logo.png",
  "description": "Sales dialer with power and parallel dialing, call recording, transcripts, AI summaries, and an AI Receptionist.",
  "foundingDate": "2024",
  "sameAs": [
    "https://twitter.com/growthdialer",
    "https://www.linkedin.com/company/growth-dialer",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${bricolage.variable} ${dmSans.variable} ${jetbrainsMono.variable} ${inter.variable} ${hanken.variable} h-full antialiased`}
    >
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(organizationSchema),
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(softwareApplicationSchema),
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <PostHogProvider>
          <TooltipProvider delay={200}>
            {children}
          </TooltipProvider>
        </PostHogProvider>
        <AppToaster />
        <CookieConsent />
      </body>
    </html>
  );
}
