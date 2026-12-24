/** Minimal Telnyx answer — no heavy imports (critical webhook path). */

import { readTelephonyApiKey } from '@/lib/telephony/telnyx/env';

export interface FastAnswerResult {
  ok: boolean;
  status: number | null;
  telnyxStatus: string | null;
  errorMessage: string | null;
  responseTimeMs: number;
  answerSentAt: string;
  skipped: boolean;
  skipReason: string | null;
}

/**
 * True when client_state marks a leg that must NOT be auto-answered by us:
 * - `gd_inbound_leg_b` — the agent's SIP transfer target for inbound ring-group
 *   routing. Auto-answering it would connect the call before the agent clicks
 *   Accept; Telnyx/the agent's WebRTC client controls when this leg answers.
 * - `gd_parallel_bridge` — Parallel Dialer's agent/prospect bridge legs.
 * - `gd_agent_line` — the user's own open line in a parallel session; the browser picks it up.
 */
export function isBridgeLegClientState(raw: string | undefined): boolean {
  if (!raw) return false;
  try {
    const json = JSON.parse(Buffer.from(raw, 'base64').toString('utf8')) as Record<string, unknown>;
    return Boolean(json.gd_inbound_leg_b || json.gd_parallel_bridge || json.gd_agent_line);
  } catch {
    return false;
  }
}

export async function sendTelnyxAnswerFast(callControlId: string): Promise<FastAnswerResult> {
  const answerSentAt = new Date().toISOString();
  const start = Date.now();
  const apiKey = readTelephonyApiKey();

  if (!apiKey) {
    return {
      ok: false,
      status: null,
      telnyxStatus: 'config_error',
      errorMessage: 'TELNYX_API_KEY missing',
      responseTimeMs: Date.now() - start,
      answerSentAt,
      skipped: false,
      skipReason: null,
    };
  }

  try {
    const res = await fetch(
      `https://api.telnyx.com/v2/calls/${encodeURIComponent(callControlId)}/actions/answer`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: '{}',
      },
    );

    const text = await res.text();
    const responseTimeMs = Date.now() - start;

    return {
      ok: res.ok,
      status: res.status,
      telnyxStatus: res.ok ? 'ok' : String(res.status),
      errorMessage: res.ok ? null : text.slice(0, 4000),
      responseTimeMs,
      answerSentAt,
      skipped: false,
      skipReason: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      status: null,
      telnyxStatus: 'exception',
      errorMessage: message.slice(0, 4000),
      responseTimeMs: Date.now() - start,
      answerSentAt,
      skipped: false,
      skipReason: null,
    };
  }
}

export function skippedAnswerResult(reason: string): FastAnswerResult {
  const now = new Date().toISOString();
  return {
    ok: true,
    status: null,
    telnyxStatus: 'skipped',
    errorMessage: null,
    responseTimeMs: 0,
    answerSentAt: now,
    skipped: true,
    skipReason: reason,
  };
}
