# Product analytics (PostHog)

Internal doc. This covers the activation and revenue funnel. Errors and performance
stay in Sentry. PostHog is **off unless a project key is set** (see Environment variables). Google Analytics has its own built-in id.

## Architecture

| Piece | File |
|---|---|
| Init, runs before hydration (Next 16 `instrumentation-client`) | `instrumentation-client.ts` → `initAnalytics()` |
| Browser helpers (`track`, `identifyUser`, `resetAnalytics`, dial-session context, first touch) | `lib/analytics/client.ts` |
| Typed event dictionary | `lib/analytics/events.ts` |
| PII scrubbers used by browser and server | `lib/analytics/privacy.ts` |
| Server capture over plain HTTP, no SDK | `lib/analytics/server.ts` |
| Identify, group and reset on sign-out | `components/PostHogIdentify.tsx` (mounted in the dashboard layout) |
| React context for `posthog-js/react` hooks | `components/PostHogProvider.tsx` |

Pageviews use `capture_pageview: 'history_change'`, so the old manual `PostHogPageView` component was removed.

## Privacy safeguards

- **No-op without a key.** Nothing loads when the key is unset, during SSR, or when the browser sends **Do-Not-Track** or **Global Privacy Control**. `respect_dnt: true` is also set.
- **Session replay:** `maskAllInputs: true`, `maskTextSelector: '*'` (all text masked), `<audio>`/`<video>`/`[data-analytics-block]` blocked, and network headers and bodies are not recorded.
- **Autocapture:** `mask_all_text` and `mask_all_element_attributes` are on, so no lead names or numbers reach click events. `mask_personal_data_properties` is also on.
- **`before_send` scrubber** runs on every event and on `$set`/`$set_once`:
  - drops keys like `phone`, `email`, `name`, `company`, `notes`, `transcript`, `summary`, `message`, `contact`, `token`
  - redacts any value that looks like a phone number or email
  - removes all query params from URLs except `utm_*`, `plan`, `cycle` and `seats`
  - redacts phone-like path segments
- **Identify traits:** only `role`, `workspace_id`, `auth_method`, `signup_at`, first-touch UTMs and plan traits (`plan`, `plan_status`, `billing_cycle`, `seats`). **No email or name.** This change removed the email trait the old code sent.
- **Dispositions** are forced to a slug (`safeSlug`). Notes are never sent.
- **Reset on logout:** `resetAnalytics()` runs in the user menu sign-out and after account deletion, and when the session ends in another tab. Signing in as a different user also resets the browser first.
- **Europe:** browsers on a European time zone are counted without cookies or a stored visitor id (`persistence: 'memory'`, first touch and known user kept in memory) and never replayed, because there is no consent banner. One thing is still stored: the `gd_signup_tracked` flag after a sign-up, so it is not counted twice.
- **Exceptions:** `capture_exceptions: false` (Sentry owns errors).

Recommended PostHog project settings: turn on "Discard client IP data" and set a data retention period.

## Environment variables (Vercel)

| Var | Scope | Required | Notes |
|---|---|---|---|
| `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` | Production | **yes** (or the next one) | Filled in by the Vercel Marketplace install (`posthog-erin-pebble`, connected to the `growthdialer` project on 24 Dec 2026, Production only). Do not edit by hand. |
| `NEXT_PUBLIC_POSTHOG_KEY` | Production | no, overrides the one above | Project API key (`phc_…`). Inlined at build time, so **redeploy after setting it**. Server events reuse it. |
| `NEXT_PUBLIC_POSTHOG_HOST` | same | no | Defaults to `https://us.i.posthog.com`. EU: `https://eu.i.posthog.com`. A relative reverse-proxy path such as `/ingest` works in the browser; the server falls back to `POSTHOG_HOST`/US. |
| `NEXT_PUBLIC_POSTHOG_UI_HOST` | same | no | Only needed with a reverse proxy, e.g. `https://us.posthog.com`. |
| `POSTHOG_KEY` | server | no | Overrides the key for server events (same project key). |
| `POSTHOG_HOST` | server | no | Absolute ingest host for server events. |

Tip: leave the key unset in Preview, or use a separate PostHog project, so test traffic stays out of production data. Server billing events carry `sandbox: true|false`.

## Event dictionary

Group type: `workspace` (key = user id. Tenancy is per account today, so each account is its own workspace.)

| Event | Fired from | Properties |
|---|---|---|
| `signed_up` | Email: `components/auth/AuthExperience.tsx` on successful `signUp` for a new identity (also identifies). OAuth: `components/PostHogIdentify.tsx` when the account is under 15 min old. Deduped per user per browser. | `method` (`email`/`google`), `first_utm_*`, `first_referring_domain`, `first_landing_path` |
| `workspace_created` | Same call as `signed_up` (personal workspace created with the account) | `workspace_type: 'personal'` |
| `number_claimed` | `app/(dashboard)/numbers/page.tsx` after a successful purchase ("Claim a caller ID") | `country` (ISO code), `number_type` |
| `leads_imported` | `components/ImportLeadsDialog.tsx` after a successful CSV import | `count`, `skipped`, `invalid` (counts only) |
| `mic_tested` | `contexts/webphone-context.tsx` `requestMicPermission` (the mic permission check; no separate mic-test screen exists) | `result` (`granted`/`denied`) |
| `dial_session_started` | Power: `hooks/use-power-dialer.ts` `start`. Parallel: `hooks/use-parallel-dialer.ts` `start`. Manual: first manual call in `app/(dashboard)/dialer/page.tsx` `initiateCall` when no power or parallel session is active. | `mode` (`manual`/`power`/`parallel`), `lines` |
| `call_connected` | `contexts/webphone-context.tsx` `promoteCallToActive` (once per call, when the voice leg goes active) | `direction`, `mode` (when a session is active) |
| `call_dispositioned` | `contexts/call-orchestrator-context.tsx` `saveDisposition` (dialer), `app/(dashboard)/incoming/incoming-page-client.tsx` (inbound wrap-up), `app/(dashboard)/recordings/[id]/page.tsx` (edit after the call) | `disposition` (slug), `source`, `mode` |
| `ai_summary_viewed` | `app/(dashboard)/recordings/[id]/page.tsx` when the AI Insights tab renders a successful analysis | `surface: 'recording_detail'` |
| `crm_connected` | HubSpot OAuth return (`?connected=hubspot`) in `components/integrations/useIntegrationsMarketplace.ts`, and webhook/API-key saves in `components/integrations/IntegrationModal.tsx` | `provider` (catalog id, e.g. `hubspot`, `zapier`, `webhook`) |
| `checkout_started` | `app/checkout/purchase-experience.tsx`: embedded checkout shown (once per checkout session) or redirect checkout clicked | `plan`, `cycle`, `seats`, `flow` (`embedded`/`redirect`) |
| `plan_started` | **Server:** `lib/billing/sync-membership.ts` after a membership sync moves the subscription into `active`/`trialing` (webhook and in-app sync) | `plan`, `cycle`, `seats`, `status`, `sandbox`, `source: 'server'`; also `$set` plan traits |
| `plan_cancelled` | **Server:** same path, the first time a membership becomes `cancel_at_period_end` or `canceled` | `plan`, `cycle`, `seats`, `at_period_end`, `sandbox`, `source: 'server'` |

Automatic events: `$pageview`, `$pageleave`, `$autocapture` (masked), `$identify`, `$groupidentify`.

### Known limitations

- `call_connected` fires when the browser voice leg becomes active. For outbound calls this is normally the answer. Carrier early media can make it fire slightly early.
- A resumed power session (restored after a page reload) does not re-fire `dial_session_started`, so `mode` can be missing on calls in that session.
- An OAuth signup that first loads the app more than 15 minutes after account creation is not counted as `signed_up`.
- The HubSpot OAuth callback trusts an unsigned `state` value (`app/api/integrations/hubspot/callback/route.ts`). This is a security issue, not an analytics issue, and should get its own fix.

### Adding an event

1. Add it to `AnalyticsEvents` in `lib/analytics/events.ts` with coarse properties only.
2. Call `track('event', {...})` (browser) or `captureServerEvent('event', userId, {...})` (server).
3. Document it in the table above.

## PostHog insights to create

1. **Signup → first connected call (funnel)**
   - Steps: `signed_up` → `number_claimed` → `leads_imported` → `dial_session_started` → `call_connected` → `call_dispositioned`
   - Aggregate by unique persons. Conversion window: 14 days. Breakdown: `first_utm_source` (person) or `method`.
2. **Day-0 activation (trend or funnel)**
   - Funnel `signed_up` → `call_connected` with a **1-day** conversion window, shown as a weekly trend of conversion rate.
   - Alternative: a cohort "performed `call_connected` within 1 day of `signed_up`" divided by all signups that week.
3. **Trial → paid (funnel)**
   - Steps: `signed_up` → `checkout_started` → `plan_started`.
   - Filter `plan_started.sandbox = false` and `status = active`. Conversion window: 30 days. Breakdown: `plan`, `cycle`.
   - Add a companion trend: weekly `plan_cancelled` count (filter `sandbox = false`).
4. **Weekly active reps (trend)**
   - Unique users performing `call_connected` (or `call_dispositioned`), interval **week**.
   - Also chart "unique workspaces" via the `workspace` group aggregation to see team-level activity.
