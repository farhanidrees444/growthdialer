import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import {
  SAMPLE_LEADS,
  SAMPLE_LEAD_NOTE,
  SAMPLE_LEAD_SOURCE,
  SAMPLE_LEAD_TAG,
} from '@/lib/onboarding/sample-leads';

/**
 * POST /api/leads/sample — onboarding "Use sample list".
 * Inserts up to 3 practice leads with fictional, non-dialable numbers.
 * Idempotent: samples that already exist (not deleted) are skipped.
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = user.id;

    const rateLimited = await enforceRateLimit(request, 'leadsImport', userId);
    if (rateLimited) return rateLimited;

    const body = await request.json().catch(() => ({}));
    const access = await requireWorkspaceFromRequest(request, supabase, userId, {
      permission: 'CREATE_LEADS',
      body,
    });
    if (isWorkspaceError(access)) return access;

    const phones = SAMPLE_LEADS.map((l) => l.phone);
    const { data: existing, error: existingErr } = await supabase
      .from('leads')
      .select('phone')
      .eq('user_id', userId)
      .in('phone', phones)
      .is('deleted_at', null);
    if (existingErr) {
      console.error('[leads/sample] lookup failed:', existingErr.message);
      return NextResponse.json({ error: 'Could not add the sample list' }, { status: 500 });
    }

    const have = new Set((existing ?? []).map((r) => r.phone as string));
    const now = new Date().toISOString();
    const rows = SAMPLE_LEADS.filter((l) => !have.has(l.phone)).map((l) => ({
      user_id: userId,
      name: `${l.first_name} ${l.last_name}`,
      first_name: l.first_name,
      last_name: l.last_name,
      phone: l.phone,
      company: l.company,
      title: l.title,
      notes: SAMPLE_LEAD_NOTE,
      tags: [SAMPLE_LEAD_TAG],
      source: SAMPLE_LEAD_SOURCE,
      status: 'new',
      created_at: now,
      updated_at: now,
    }));

    if (rows.length === 0) {
      return NextResponse.json({ success: true, inserted: 0, alreadyPresent: true });
    }

    const { error: insertErr } = await supabase.from('leads').insert(rows);
    if (insertErr) {
      console.error('[leads/sample] insert failed:', insertErr.message);
      return NextResponse.json({ error: 'Could not add the sample list' }, { status: 500 });
    }

    return NextResponse.json({ success: true, inserted: rows.length });
  } catch (err) {
    console.error('[leads/sample] error:', err);
    return NextResponse.json({ error: 'Could not add the sample list' }, { status: 500 });
  }
}
