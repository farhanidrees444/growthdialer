# GrowthDialer Founder Console

A separate Next.js app, used only by the founder, to run the business from one screen. It is not part of the product: it has its own login, its own deployment (admin.growthdialer.com) and no links to or from the product's login.

## Deploy (Vercel)

1. New Vercel project from this repo. Root Directory: `admin-console`. Framework: Next.js.
   Keep "Include files outside the root directory in the Build Step" on (the build reads product files, see below).
2. Domain: `admin.growthdialer.com`.
3. Run `supabase/migrations/20261219230000_admin_console_auth.sql` (repo root) in the product's Supabase SQL editor.
4. Set the env vars below, deploy, open `/setup`, enter `ADMIN_SETUP_TOKEN`, choose a password, scan the QR code with an authenticator app, confirm a code and save the 10 recovery codes.
5. Remove `ADMIN_SETUP_TOKEN` and redeploy. `/setup` is a 404 from then on (it is also closed as soon as the credentials row exists).

## Env vars (names only)

Required: `ADMIN_SESSION_SECRET` (≥ 32 bytes, random), `ADMIN_ENCRYPTION_KEY` (≥ 32 chars, random; changing it invalidates the authenticator and recovery codes), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `WHOP_SANDBOX` (same value as the product; `false` for live revenue).

First run only: `ADMIN_SETUP_TOKEN` (≥ 24 chars).

Optional: `ADMIN_EMAIL` (default founder address), `ADMIN_NAME`, `ADMIN_TIMEZONE` (default Asia/Karachi), `ADMIN_CONSOLE_URL` (default https://admin.growthdialer.com), `RESEND_API_KEY` + `ADMIN_EMAIL_FROM` (emailed reset links), `VERCEL_API_TOKEN` + `VERCEL_PROJECT_ID` (+ `VERCEL_TEAM_ID`) of the product project (deploy feed, product env-name checklist), `TELNYX_API_KEY` (voice balance), `BILLING_ACCESS_GRANDFATHERED_BEFORE` (same as product), `PRODUCT_URL`, `POSTHOG_PERSONAL_API_KEY` + `POSTHOG_PROJECT_ID` (reserved for visitor counts).

## Auth

- One allowed email. Sign-in needs email + password (bcrypt, cost 12) + a 6-digit TOTP code. TOTP steps cannot be replayed.
- Credentials: one row in `public.admin_console_auth` (service role only). The TOTP secret is AES-256-GCM encrypted with `ADMIN_ENCRYPTION_KEY`; recovery codes are stored as HMAC-SHA256 hashes.
- Session: HS256 JWT (jose) in an httpOnly, Secure, SameSite=Strict `__Host-` cookie, 12 hours. `proxy.ts` checks the signature on every request; every page, server action and route handler re-checks it against the database (a session version changes when the password or authenticator changes, which signs out other sessions).
- 5 failed attempts (any form) lock everything for 15 minutes.
- Recovery (`/recover`): recovery code + authenticator code → new password; password + recovery code → new authenticator; or, with `RESEND_API_KEY`, a signed single-use 30-minute link emailed to the console email only (the authenticator is still needed to sign in).
- All pages `noindex`, `robots.txt` disallows everything, nonce-based CSP, `frame-ancestors 'none'`, HSTS.

## Data

Live data comes from the product's Supabase with the service role, read server-side only, and every source fails soft (an empty state instead of an error). Heavy cross-tenant reads stay warm for 60 s per server instance.

Build-time data comes from the product repo: `scripts/sync-repo-data.mjs` runs on `postinstall`, `predev` and `prebuild` and writes `generated/repo-data.json` (gitignored) with

- the feature status board from `lib/marketing/feature-status.ts`,
- blog page sources from `app/(marketing)/blog/*/page.tsx` (SEO checks run in `lib/logic/content.ts`),
- comparison pages, sitemap paths and competitor pages,
- plan prices from `lib/billing/catalog.ts` and the trial length from `lib/marketing/plan-pricing.ts`.

Redeploy the console to refresh them. If the parent folder is not readable, the file is still written and the sections show an empty state.

## Develop

```bash
npm install
npm run dev          # http://localhost:3100
npm run typecheck && npm run lint && npm test
npm run build
```
