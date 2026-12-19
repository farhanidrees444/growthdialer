import { NextResponse, type NextRequest } from 'next/server';
import { adminContext, isMissingRelation } from '@/lib/data/db';
import { getAllUsers } from '@/lib/data/load';
import type { SearchResult } from '@/components/shell/search';

/** Strip characters that would break a PostgREST `or=` filter or act as wildcards. */
function cleanTerm(raw: string): string {
  return raw.replace(/[,()%*\\"'`_]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

const NO_STORE = { 'Cache-Control': 'private, no-store' };

/** GET /api/search?q= — the ⌘K palette: customers by email, website leads, knowledge-base docs. Founder session only. */
export async function GET(req: NextRequest) {
  const ctx = await adminContext();
  if (!ctx.ok) return NextResponse.json({ error: ctx.error }, { status: ctx.status, headers: NO_STORE });

  const q = cleanTerm(req.nextUrl.searchParams.get('q') ?? '');
  const empty: SearchResult = { users: [], leads: [], docs: [], notes: [] };
  if (q.length < 2) return NextResponse.json(empty, { headers: NO_STORE });

  const like = `%${q}%`;
  const needle = q.toLowerCase();
  const [usersRes, leadsRes, docsRes] = await Promise.all([
    getAllUsers(),
    ctx.db
      .from('marketing_leads')
      .select('id, name, email, company, status')
      .or(`email.ilike.${like},name.ilike.${like},company.ilike.${like}`)
      .order('created_at', { ascending: false })
      .limit(6),
    ctx.db
      .from('admin_kb_docs')
      .select('id, title, updated_at')
      .or(`title.ilike.${like},body_md.ilike.${like}`)
      .order('updated_at', { ascending: false })
      .limit(6),
  ]);

  const result: SearchResult = { ...empty, notes: [] };
  if (usersRes) {
    result.users = usersRes.users
      .filter((u) => u.email?.toLowerCase().includes(needle))
      .slice(0, 8)
      .map((u) => ({ id: u.id, email: u.email ?? '', createdAt: u.created_at }));
  } else {
    result.notes.push('Customers unavailable (database env not set).');
  }
  if (leadsRes.error) {
    if (!isMissingRelation(leadsRes.error)) console.error('[CONSOLE] search leads failed:', leadsRes.error.message);
  } else {
    result.leads = (leadsRes.data ?? []) as SearchResult['leads'];
  }
  if (docsRes.error) {
    if (isMissingRelation(docsRes.error)) result.notes.push('Knowledge base table missing.');
    else console.error('[CONSOLE] search docs failed:', docsRes.error.message);
  } else {
    result.docs = ((docsRes.data ?? []) as { id: string; title: string; updated_at: string }[]).map((d) => ({
      id: d.id,
      title: d.title,
      updatedAt: d.updated_at,
    }));
  }
  return NextResponse.json(result, { headers: NO_STORE });
}
