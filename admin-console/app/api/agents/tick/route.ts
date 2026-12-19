import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/data/db';
import { runAgents } from '@/lib/data/agents';

/**
 * Heartbeat for the AI Team, called every 5 minutes by the database
 * scheduler. Needs no secret on purpose: it takes no input, returns nothing
 * private, and runs at most once per 4 minutes however often it is called.
 * Agents only read product data and write suggestions.
 * The site crawl runs once an hour (the first tick of each hour).
 */
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const MIN_GAP_MS = 4 * 60_000;
const NO_STORE = { 'Cache-Control': 'no-store' };

export async function GET() {
  const db = adminDb();
  if (!db) return NextResponse.json({ ok: false }, { status: 503, headers: NO_STORE });
  const last = await db.from('admin_agent_runs').select('started_at').order('started_at', { ascending: false }).limit(1);
  const lastAt = last.data?.[0]?.started_at ? Date.parse(last.data[0].started_at) : 0;
  if (Date.now() - lastAt < MIN_GAP_MS) return NextResponse.json({ ok: true, skipped: true }, { headers: NO_STORE });
  const crawl = new Date().getUTCMinutes() < 5;
  const res = await runAgents({ trigger: 'cron', crawl });
  return NextResponse.json({ ok: res.ok, crawl }, { status: res.ok ? 200 : 500, headers: NO_STORE });
}
