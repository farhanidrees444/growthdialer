# GrowthDialer Founder Console

A separate Next.js app, used only by the founder, to run the business from one screen. It is not part of the product: it has its own login, its own deployment (admin.growthdialer.com) and no links to or from the product's login.

## Deploy (Vercel)

1. New Vercel project from this repo. Root Directory: `admin-console`. Framework: Next.js.
   Keep "Include files outside the root directory in the Build Step" on (the build reads product files, see below).
2. Domain: `admin.growthdialer.com`.
3. Run `supabase/migrations/20261219230000_admin_console_auth.sql` and `supabase/migrations/20261220000000_admin_agents.sql` (repo root) in the product's Supabase SQL editor.
4. Set the env vars below, deploy, open `/setup`, enter `ADMIN_SETUP_TOKEN`, choose a password, scan the QR code with an authenticator app, confirm a code and save the 10 recovery codes.
5. Remove `ADMIN_SETUP_TOKEN` and redeploy. `/setup` is a 404 from then on (it is also closed as soon as the credentials row exists).

## Env vars (names only)

Required: `ADMIN_SESSION_SECRET` (≥ 32 bytes, random), `ADMIN_ENCRYPTION_KEY` (≥ 32 chars, random; changing it invalidates the authenticator and recovery codes), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `WHOP_SANDBOX` (same value as the product; `false` for live revenue).

First run only: `ADMIN_SETUP_TOKEN` (≥ 24 chars).

AI Team: `CRON_SECRET` (≥ 16 chars; Vercel sends it to the daily cron as `Authorization: Bearer …`). Optional LLM drafts: `AGENT_LLM_ENABLED=true` plus `ANTHROPIC_API_KEY` or `GEMINI_API_KEY` (optional `AGENT_LLM_MODEL`). Status strip extra projects: `VERCEL_API_PROJECT_ID`, `VERCEL_DOCS_PROJECT_ID`.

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

## Layout

No sidebar. Top to bottom: status strip (users online in the dialer, AI team scheduler, App / API / Docs deploy state + commit + age), alert pills (red = problem, green = ok; pills without data are hidden), the blue money band (revenue last month (estimate), expected this month, expenses, profit, paid users), the red next-meeting / reminder bar (Late, Reschedule, No show, After demo, Demo, Profile; Complete, Snooze, View user, View all), then the black header (GrowthDialer Admin, + Add reminder, ⌘K search, Logout) and the black section nav with dropdowns. Overview starts with the Users strip; every cell opens Customers with that segment.

## AI Team (`/team`, `/team/<agent>`, `/decide`)

Five agents run deterministic rules over a read-only snapshot of the product (`lib/logic/agent-rules.ts`, unit tested) and store suggestions in `admin_agent_findings`:

- **Mark** (chief of staff): one inbox of everything (tabs Everything / Needs you / Customers / Money / Tech / Marketing & social / My day), daily brief, overdue reminders, threads with replies.
- **Paul** (tech support): accounts set up with a number and leads but no call 3 days after signup, failed-call spikes, numbers releasing within 3 days, webhook processing errors, stalled sequences, failed production deploy.
- **Jake** (account manager): signup → number → leads → first call → connected → paid; flags accounts stuck past each stage's limit and connected trials ending in 2 days, with a next-message draft.
- **Ava** (marketing): website leads waiting > 24 h (reply draft), days since the last blog post, SEO issues per post, posts older than 6 months.
- **Finn** (finance): churn vs 3% goal / 5% limit, failed payments (dunning draft), accounts cancelling, expenses not entered, negative profit, revenue drop vs last month, low voice balance.

Safety: agents never send or change anything. Approve / Reject / Snooze / More info only update the finding's status and log a line in its thread; drafts are for the founder to send himself. A run updates findings by `dedupe_key`, never reopens what was rejected or done, and closes waiting items whose problem went away (only when every source of that agent was read).

Runs: `POST /api/agents/run` ("Run now", founder session, same origin) or `GET` from the daily Vercel cron in `vercel.json` (needs `CRON_SECRET`). Without the migration the pages show a live preview (computed on the fly, decisions disabled). An LLM is never needed; with `AGENT_LLM_ENABLED=true` and a key, up to 8 new drafts per run are polished by the model (that sends the finding's text, which may include a customer email, to the provider).
