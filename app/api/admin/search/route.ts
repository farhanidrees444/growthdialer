import { NextResponse, type NextRequest } from 'next/server';
import { adminContext, isMissingRelation } from '@/lib/admin/db';
import { getAllUsers } from '@/lib/admin/load';

export const dynamic = 'force-dynamic';

export interface AdminSearchResult {
  users: { id: string; email: string; createdAt: string }[];
  leads: { id: string; name: string; email: string; company: string; status: string | null }[];
  docs: { id: string; title: string; updatedAt: string }[];
  notes: string[];
}

/** Strip characters that would break a PostgREST `or=` filter or act as wildcards. */
function cleanTerm(raw: string): string {
  return raw.replace(/[,()%*\\"'`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

/**
 * GET /api/admin/search?q= — the admin ⌘K palette: users by email, website
 * leads, knowledge-base docs. Platform admins only; everyone else gets 404.
 */
export async function GET(req: NextRequest) {
  const ctx = await adminContext();
  if (!ctx.ok) return new NextResponse(null, { status: ctx.status === 404 ? 404 : ctx.status });

  const q = cleanTerm(req.nextUrl.searchParams.get('q') ?? '');
  const empty: AdminSearchResult = { users: [], leads: [], docs: [], notes: [] };
  if (q.length < 2) return NextResponse.json(empty, { headers: { 'Cache-Control': 'private, no-store' } });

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

  const result: AdminSearchResult = { ...empty, notes: [] };
  if (usersRes) {
    result.users = usersRes.users
      .filter((u) => u.email?.toLowerCase().includes(needle))
      .slice(0, 8)
      .map((u) => ({ id: u.id, email: u.email ?? '', createdAt: u.created_at }));
  } else {
    result.notes.push('Users unavailable (service role key not set).');
  }
  if (leadsRes.error) {
    if (!isMissingRelation(leadsRes.error)) console.error('[ADMIN] search leads failed:', leadsRes.error.message);
  } else {
    result.leads = (leadsRes.data ?? []) as AdminSearchResult['leads'];
  }
  if (docsRes.error) {
    if (isMissingRelation(docsRes.error)) result.notes.push('Knowledge base needs migration 20261219210000_admin_panel.sql.');
    else console.error('[ADMIN] search docs failed:', docsRes.error.message);
  } else {
    result.docs = ((docsRes.data ?? []) as { id: string; title: string; updated_at: string }[]).map((d) => ({
      id: d.id,
      title: d.title,
      updatedAt: d.updated_at,
    }));
  }

  return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
}
