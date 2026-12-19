import { NextResponse, type NextRequest } from 'next/server';
import { getSession } from '@/lib/auth/session';
import { safeEqual } from '@/lib/auth/secrets';
import { readEnv } from '@/lib/env';
import { runAgents } from '@/lib/data/agents';
import { isAgentId, type AgentId } from '@/lib/logic/agents';

/**
 * Run the AI Team and store what it found.
 *
 * - GET: the daily Vercel cron (vercel.json). Needs `Authorization: Bearer <CRON_SECRET>`.
 * - POST: "Run now" from the console (founder session, same origin) or a
 *   caller with the CRON_SECRET header. Body: `{ "agent": "paul" }` (optional).
 *
 * Agents only read product data and write suggestions; nothing is sent.
 */
export const maxDuration = 60;

const NO_STORE = { 'Cache-Control': 'private, no-store' };

/** CRON_SECRET from `Authorization: Bearer …` or `x-cron-secret`; at least 16 characters. */
function hasCronSecret(req: NextRequest): boolean {
  const secret = readEnv('CRON_SECRET');
  if (!secret || secret.length < 16) return false;
  const auth = req.headers.get('authorization') ?? '';
  const given = auth.startsWith('Bearer ') ? auth.slice(7).trim() : (req.headers.get('x-cron-secret') ?? '').trim();
  return given.length > 0 && safeEqual(given, secret);
}

function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).host === req.nextUrl.host;
  } catch {
    return false;
  }
}

async function run(agents: AgentId[] | undefined, trigger: 'cron' | 'manual') {
  const res = await runAgents({ agents, trigger });
  const status = res.ok ? 200 : res.reason === 'missing_table' || res.reason === 'no_db' ? 503 : 500;
  return NextResponse.json(res, { status, headers: NO_STORE });
}

export async function GET(req: NextRequest) {
  if (!hasCronSecret(req)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE });
  return run(undefined, 'cron');
}

export async function POST(req: NextRequest) {
  let trigger: 'cron' | 'manual';
  if (hasCronSecret(req)) trigger = 'cron';
  else if (sameOrigin(req) && (await getSession())) trigger = 'manual';
  else return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE });

  let agents: AgentId[] | undefined;
  try {
    const body = (await req.json().catch(() => ({}))) as { agent?: unknown };
    if (body?.agent !== undefined) {
      if (!isAgentId(body.agent)) return NextResponse.json({ error: 'Unknown agent' }, { status: 400, headers: NO_STORE });
      agents = [body.agent];
    }
  } catch {
    agents = undefined;
  }
  return run(agents, trigger);
}
