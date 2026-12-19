/**
 * Optional: let an LLM polish a finding's message draft.
 *
 * Off unless AGENT_LLM_ENABLED=true AND a key is set (ANTHROPIC_API_KEY or
 * GEMINI_API_KEY). Findings carry customer data (emails, names), so nothing
 * is sent anywhere without that explicit flag. The panel never needs this:
 * every finding already has a deterministic draft, and any failure here
 * keeps it. Admin-only code, so vendors are named.
 */
import 'server-only';
import { readEnv } from '@/lib/env';
import { soft } from '@/lib/data/soft';
import type { FindingDraft } from '@/lib/logic/agents';

const TIMEOUT_MS = 10_000;
/** Drafts polished per run, at most. */
export const LLM_MAX_PER_RUN = 8;

export type LlmProvider = 'anthropic' | 'gemini';

export function llmConfig(): { enabled: boolean; provider: LlmProvider | null } {
  const flag = readEnv('AGENT_LLM_ENABLED') === 'true';
  const provider: LlmProvider | null = readEnv('ANTHROPIC_API_KEY') ? 'anthropic' : readEnv('GEMINI_API_KEY') ? 'gemini' : null;
  return { enabled: flag && provider != null, provider };
}

const SYSTEM =
  'You rewrite short customer messages for the founder of GrowthDialer, a sales dialer. Keep it under 90 words, warm and direct, plain text, no subject line, no placeholders, no promises about pricing. Never name infrastructure vendors (say "voice service", "billing portal"). Return only the message.';

function prompt(f: FindingDraft): string {
  return [`Situation: ${f.title}`, '', f.detailsMd.slice(0, 1500), '', 'Current draft:', f.draftMd ?? ''].join('\n');
}

async function anthropic(text: string): Promise<string | null> {
  const key = readEnv('ANTHROPIC_API_KEY');
  if (!key) return null;
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: readEnv('AGENT_LLM_MODEL') ?? 'claude-haiku-4-5',
      max_tokens: 400,
      system: SYSTEM,
      messages: [{ role: 'user', content: text }],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: 'no-store',
  });
  if (!r.ok) {
    console.error('[CONSOLE] agent LLM (anthropic) failed with status', r.status);
    return null;
  }
  const j = (await r.json()) as { content?: { type: string; text?: string }[] };
  return j.content?.find((c) => c.type === 'text')?.text?.trim() || null;
}

async function gemini(text: string): Promise<string | null> {
  const key = readEnv('GEMINI_API_KEY');
  if (!key) return null;
  const model = readEnv('AGENT_LLM_MODEL') ?? 'gemini-2.5-flash';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text }] }],
      generationConfig: { maxOutputTokens: 400, temperature: 0.4 },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: 'no-store',
  });
  if (!r.ok) {
    console.error('[CONSOLE] agent LLM (gemini) failed with status', r.status);
    return null;
  }
  const j = (await r.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  return j.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim() || null;
}

/** Polished draft, or null (disabled, no draft, error, timeout). */
export async function polishDraft(f: FindingDraft): Promise<string | null> {
  const cfg = llmConfig();
  if (!cfg.enabled || !f.draftMd) return null;
  const text = prompt(f);
  const out = await soft(() => (cfg.provider === 'anthropic' ? anthropic(text) : gemini(text)), TIMEOUT_MS + 500);
  return out ? out.slice(0, 4000) : null;
}
