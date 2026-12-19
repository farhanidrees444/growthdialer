import path from "node:path";
import type { NextConfig } from "next";

/**
 * Founder Console: a separate deployment (Vercel Root Directory = admin-console).
 * Content-Security-Policy is set per request in proxy.ts (nonce-based);
 * the static security headers live here so they apply to every response,
 * including static assets.
 */
// This app lives inside the product repo; pin the workspace root to this
// folder so the product's files (instrumentation, lockfile) are never picked up.
const root = path.resolve(__dirname);

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: { root },
  outputFileTracingRoot: root,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
