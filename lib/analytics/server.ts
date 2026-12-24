/**
 * Server-side product analytics via the PostHog capture HTTP API.
 * No SDK dependency: a single fetch with a short timeout. Never throws and
 * never blocks billing logic for more than ~2.5s.
 */
import { scrubProperties } from './privacy';
import { WORKSPACE_GROUP, type AnalyticsEventName, type AnalyticsEvents } from './events';

const DEFAULT_HOST = 'https://us.i.posthog.com';

function serverHost(): string {
  const candidates = [process.env.POSTHOG_HOST, process.env.NEXT_PUBLIC_POSTHOG_HOST];
  for (const raw of candidates) {
    const value = raw?.trim();
    // Relative proxy paths (e.g. "/ingest") only work in the browser.
    if (value && /^https?:\/\//i.test(value)) return value.replace(/\/+$/, '');
  }
  return DEFAULT_HOST;
}

function serverKey(): string {
  return process.env.POSTHOG_KEY?.trim() || process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim() || process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN?.trim() || '';
}

export async function captureServerEvent<E extends AnalyticsEventName>(
  event: E,
  distinctId: string,
  properties: AnalyticsEvents[E],
  personProps?: Record<string, string | number | boolean>,
): Promise<void> {
  const apiKey = serverKey();
  if (!apiKey || !distinctId) return;
  try {
    await fetch(`${serverHost()}/i/v0/e/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(2500),
      body: JSON.stringify({
        api_key: apiKey,
        event,
        distinct_id: distinctId,
        timestamp: new Date().toISOString(),
        properties: {
          ...scrubProperties(properties as Record<string, unknown>),
          $groups: { [WORKSPACE_GROUP]: distinctId },
          ...(personProps ? { $set: scrubProperties(personProps) } : {}),
          $lib: 'growthdialer-server',
        },
      }),
    });
  } catch {
    console.warn('[analytics] server capture failed', event);
  }
}
