/**
 * All AI runs on the voice provider's own AI platform (one API key, one bill):
 *   - chat completions (OpenAI-compatible)   POST /v2/ai/openai/chat/completions
 *   - speech-to-text, file based             POST /v2/ai/audio/transcriptions
 *   - embeddings (768 dims, matches pgvector) POST /v2/ai/openai/embeddings
 * Server-only. Vendor names stay in logs; user-facing errors say "AI service".
 */

const API_BASE = 'https://api.telnyx.com/v2';

/** Primary first; the next one is tried when a model errors or returns nothing. */
const DEFAULT_CHAT_MODELS = ['zai-org/GLM-5.3-Flash', 'google/gemma-4-31B-it'];
const TRANSCRIBE_MODEL = 'deepgram/nova-3';
const TRANSCRIBE_FALLBACK_MODEL = 'openai/whisper-large-v3-turbo';
const EMBEDDING_MODEL = 'Qwen/Qwen3-Embedding-8B';
export const EMBEDDING_DIMENSIONS = 768;

export function isAiConfigured(): boolean {
  return Boolean(process.env.TELNYX_API_KEY?.trim());
}

function apiKey(): string {
  const key = process.env.TELNYX_API_KEY?.trim();
  if (!key) throw new Error('AI service is not configured');
  return key;
}

export function chatModels(): string[] {
  const fromEnv = process.env.AI_CHAT_MODEL?.trim();
  return [...new Set([...(fromEnv ? [fromEnv] : []), ...DEFAULT_CHAT_MODELS])];
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

async function postChat(
  model: string,
  messages: ChatMessage[],
  temperature: number,
  maxTokens: number,
  json: boolean,
): Promise<Response> {
  return fetch(`${API_BASE}/ai/openai/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
    signal: AbortSignal.timeout(90_000),
  });
}

/** One chat completion, falling through the model list on failure. */
export async function chatCompletion(opts: {
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  json?: boolean;
}): Promise<{ text: string; model: string }> {
  const temperature = opts.temperature ?? 0.3;
  const maxTokens = opts.maxTokens ?? 4000;
  let lastErr: unknown = new Error('No AI model available');

  for (const model of chatModels()) {
    try {
      let res = await postChat(model, opts.messages, temperature, maxTokens, !!opts.json);
      if (!res.ok && opts.json && res.status === 400) {
        // Some models reject response_format — the prompt already asks for JSON.
        res = await postChat(model, opts.messages, temperature, maxTokens, false);
      }
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`chat ${model} → ${res.status}: ${body.slice(0, 300)}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string | null } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim() ?? '';
      if (!text) throw new Error(`chat ${model} → empty reply`);
      return { text, model };
    } catch (err) {
      lastErr = err;
      console.warn('[AI] chat model failed:', model, String(err).slice(0, 300));
    }
  }
  throw lastErr;
}

/** Parse a JSON object from a model reply (tolerates code fences or stray text). */
export function parseJsonLoose<T>(text: string): T {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1)) as T;
    throw new Error('AI reply was not valid JSON');
  }
}

/** Ask for a JSON object and parse it. */
export async function chatJson<T>(
  prompt: string,
  opts: { system?: string; temperature?: number; maxTokens?: number } = {},
): Promise<{ data: T; model: string }> {
  const { text, model } = await chatCompletion({
    messages: [
      {
        role: 'system',
        content: opts.system
          ?? 'You are a precise sales assistant. Reply with one valid JSON object only — no markdown, no commentary.',
      },
      { role: 'user', content: prompt },
    ],
    temperature: opts.temperature,
    maxTokens: opts.maxTokens,
    json: true,
  });
  return { data: parseJsonLoose<T>(text), model };
}

// ── Speech to text ───────────────────────────────────────────────────────────

export interface TranscriptWord {
  word: string;
  start: number;
  end: number;
  speaker?: string;
}

interface SttWord {
  word?: string;
  punctuated_word?: string;
  start?: number;
  end?: number;
  speaker?: number | string;
}
interface SttSegment {
  start?: number;
  end?: number;
  text?: string;
  channel?: number;
  words?: SttWord[];
}

/**
 * Turn a verbose_json STT response into "Speaker N: …" lines plus a flat word
 * list. Recordings are dual-channel (one side per channel), so the channel
 * identifies who spoke; diarized speaker ids are the fallback.
 */
export function formatTranscript(data: { text?: string; segments?: SttSegment[] }): {
  text: string;
  words: TranscriptWord[];
} {
  const segments = [...(data.segments ?? [])].sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
  if (segments.length === 0) return { text: (data.text ?? '').trim(), words: [] };

  const lines: Array<{ label: string; text: string }> = [];
  const words: TranscriptWord[] = [];

  for (const seg of segments) {
    const firstSpeaker = seg.words?.find((w) => w.speaker !== undefined)?.speaker;
    const label = typeof seg.channel === 'number'
      ? `Speaker ${seg.channel + 1}`
      : firstSpeaker !== undefined
        ? `Speaker ${Number(firstSpeaker) + 1}`
        : '';
    const segText = (seg.text ?? '').trim();
    if (segText) {
      const last = lines[lines.length - 1];
      if (last && last.label === label) last.text += ` ${segText}`;
      else lines.push({ label, text: segText });
    }
    for (const w of seg.words ?? []) {
      const word = (w.punctuated_word ?? w.word ?? '').trim();
      if (!word) continue;
      words.push({
        word,
        start: Number(w.start ?? 0),
        end: Number(w.end ?? 0),
        ...(label ? { speaker: label } : {}),
      });
    }
  }
  words.sort((a, b) => a.start - b.start);

  const text = lines
    .map((l) => (l.label ? `${l.label}: ${l.text}` : l.text))
    .join('\n')
    .trim();
  return { text: text || (data.text ?? '').trim(), words };
}

async function postTranscription(form: FormData): Promise<Response> {
  return fetch(`${API_BASE}/ai/audio/transcriptions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey()}` },
    body: form,
    signal: AbortSignal.timeout(180_000),
  });
}

/** Transcribe call audio (mp3/wav) with speaker labels per channel. */
export async function transcribeAudio(
  buffer: ArrayBuffer,
  filename = 'recording.mp3',
  contentType = 'audio/mpeg',
): Promise<{ text: string; words: TranscriptWord[]; model: string }> {
  const file = () => new File([buffer], filename, { type: contentType });

  const form = new FormData();
  form.append('file', file());
  form.append('model', TRANSCRIBE_MODEL);
  form.append('response_format', 'verbose_json');
  form.append(
    'model_config',
    JSON.stringify({ multichannel: true, diarize: true, smart_format: true, punctuate: true }),
  );

  const res = await postTranscription(form);
  if (res.ok) {
    const data = (await res.json()) as { text?: string; segments?: SttSegment[] };
    const out = formatTranscript(data);
    return { ...out, model: TRANSCRIBE_MODEL };
  }

  const body = await res.text().catch(() => '');
  console.warn('[AI] transcription failed on', TRANSCRIBE_MODEL, res.status, body.slice(0, 300), '— trying fallback');

  const fallback = new FormData();
  fallback.append('file', file());
  fallback.append('model', TRANSCRIBE_FALLBACK_MODEL);
  const res2 = await postTranscription(fallback);
  if (!res2.ok) {
    const body2 = await res2.text().catch(() => '');
    throw new Error(`transcription → ${res2.status}: ${body2.slice(0, 300)}`);
  }
  const data2 = (await res2.json()) as { text?: string };
  return { text: (data2.text ?? '').trim(), words: [], model: TRANSCRIBE_FALLBACK_MODEL };
}

// ── Embeddings ───────────────────────────────────────────────────────────────

/** 768-dim embedding (matches the existing pgvector columns), or null on failure. */
export async function generateEmbedding(text: string): Promise<number[] | null> {
  if (!text.trim() || !isAiConfigured()) return null;
  try {
    const res = await fetch(`${API_BASE}/ai/openai/embeddings`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: EMBEDDING_MODEL,
        input: text.slice(0, 24_000),
        dimensions: EMBEDDING_DIMENSIONS,
      }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) {
      console.warn('[AI] embedding failed:', res.status, (await res.text().catch(() => '')).slice(0, 200));
      return null;
    }
    const data = (await res.json()) as { data?: Array<{ embedding?: number[] }> };
    const vec = data.data?.[0]?.embedding;
    if (!vec || vec.length !== EMBEDDING_DIMENSIONS) {
      console.warn('[AI] embedding has wrong size:', vec?.length);
      return null;
    }
    return vec;
  } catch (err) {
    console.warn('[AI] embedding error:', String(err).slice(0, 200));
    return null;
  }
}
