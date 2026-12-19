import { withSentryConfig } from "@sentry/nextjs";
import type { NextConfig } from "next";

const verificationBuild = process.env.GROWTHDIALER_VERIFY_ONLY === "true";

const nextConfig: NextConfig = {
  // Shown in the admin panel's status strip.
  env: {
    GD_BUILD_TIME: new Date().toISOString(),
  },
  // The admin Content section reads marketing page sources at runtime.
  outputFileTracingIncludes: {
    "/admin/content": ["./app/*/blog/**/*.tsx", "./app/*/compare/**/page.tsx"],
  },
  typescript: {
    tsconfigPath: "tsconfig.build.json",
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "img.logo.dev" },
    ],
  },
  async headers() {
    // Baseline hardening only. No script/connect CSP here: the browser voice
    // client (WebRTC/WebSocket) and the embedded checkout load third-party
    // origins, and a strict CSP would break them. frame-ancestors only limits
    // who may frame *our* pages; it does not affect iframes we embed.
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          {
            key: "Permissions-Policy",
            value: "microphone=(self), camera=(), geolocation=(), browsing-topics=()",
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      // Align legacy/alias auth path to the canonical /login route
      { source: "/signin", destination: "/login", permanent: false },
      { source: "/inbound", destination: "/incoming", permanent: false },
      { source: "/live-floor", destination: "/incoming", permanent: false },
      { source: "/calls", destination: "/incoming", permanent: false },
    ]
  },
};

export default withSentryConfig(nextConfig, {
  // Local/preview verification must not upload source maps or build telemetry.
  sourcemaps: { disable: verificationBuild },
  telemetry: verificationBuild ? false : undefined,
  // For all available options, see:
  // https://www.npmjs.com/package/@sentry/webpack-plugin#options

  org: "growthdialer",

  project: "sentry-sky-compass",

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // Uncomment to route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
  // This can increase your server load as well as your hosting bill.
  // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
  // side errors will fail.
  // tunnelRoute: "/monitoring",

  webpack: {
    // Enables automatic instrumentation of Vercel Cron Monitors. (Does not yet work with App Router route handlers.)
    // See the following for more information:
    // https://docs.sentry.io/product/crons/
    // https://vercel.com/docs/cron-jobs
    automaticVercelMonitors: true,

    // Tree-shaking options for reducing bundle size
    treeshake: {
      // Automatically tree-shake Sentry logger statements to reduce bundle size
      removeDebugLogging: true,
    },
  },
});
