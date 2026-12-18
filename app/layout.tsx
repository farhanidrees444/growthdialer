import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Bricolage_Grotesque, DM_Sans, JetBrains_Mono } from "next/font/google";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PostHogProvider } from "@/components/PostHogProvider";
import { PostHogPageView } from "@/components/PostHogPageView";
import { Toaster } from "sonner";
import "./globals.css";
import { planOffersJsonLd } from "@/lib/marketing/plan-pricing";

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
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
    default: "GrowthDialer — AI Sales Dialer & Conversation Intelligence",
    template: "%s | GrowthDialer",
  },
  description:
    "GrowthDialer is the AI sales dialer that records, transcribes and analyzes every call — turning conversations into summaries, sentiment and next steps automatically. 7-day free trial, no credit card.",
  keywords: [
    "AI sales dialer",
    "AI call summaries",
    "call recording software",
    "B2B dialer software",
    "conversation intelligence",
    "sales calling platform",
  ],
  authors: [{ name: "GrowthDialer" }],
  alternates: {
    canonical: "https://growthdialer.com",
  },
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: [
      { url: "/brand/mark.svg", type: "image/svg+xml" },
      { url: "/icon.png", type: "image/png", sizes: "32x32" },
      { url: "/brand/mark.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [
      { url: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
    shortcut: "/icon.png",
  },
  openGraph: {
    title: "GrowthDialer — AI Sales Dialer",
    description: "Record, transcribe and analyze every call. GrowthDialer turns conversations into AI summaries, sentiment and next steps — automatically.",
    type: "website",
    url: "https://growthdialer.com",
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
    description: "Record, transcribe and analyze every call. GrowthDialer turns conversations into AI summaries, sentiment and next steps — automatically.",
    images: ["https://growthdialer.com/og-image.png"],
  },
};

/** Real JSON-LD (a <script>, not a meta tag); offers come from the billing catalog. */
const softwareApplicationSchema = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "name": "GrowthDialer",
  "description": "AI Sales Dialer that records, transcribes and analyzes every call.",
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
      "https://linkedin.com/company/growthdialer",
    ],
  },
};

const organizationSchema = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "name": "GrowthDialer",
  "url": "https://growthdialer.com",
  "logo": "https://growthdialer.com/logo.png",
  "description": "AI sales dialer that records, transcribes and analyzes every call, turning conversations into summaries, sentiment and next steps.",
  "foundingDate": "2024",
  "sameAs": [
    "https://twitter.com/growthdialer",
    "https://linkedin.com/company/growthdialer",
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
      className={`${bricolage.variable} ${dmSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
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
            <Suspense fallback={null}>
              <PostHogPageView />
            </Suspense>
            {children}
          </TooltipProvider>
        </PostHogProvider>
        <Toaster theme="dark" position="bottom-right" richColors closeButton />
      </body>
    </html>
  );
}
