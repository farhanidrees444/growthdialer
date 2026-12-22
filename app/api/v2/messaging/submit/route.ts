import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import { businessProblems, cleanBusiness, cleanUseCase, problemsInUseCase } from '@/lib/v2/messaging-form';
import { canSubmitRegistration, submitRegistration } from '@/lib/v2/texting-provider';

const SENDABLE = new Set(['ready', 'brand_failed', 'rejected']);

/** Send the saved registration to the carriers for review. */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const access = await requireWorkspaceFromRequest(request, supabase, user.id);
  if (isWorkspaceError(access)) return access;

  if (!canSubmitRegistration(user.id)) return NextResponse.json({ error: 'Submitting for review is not open yet. Your details are saved.' }, { status: 403 });
  const service = createServiceClient();
  if (!service) return NextResponse.json({ error: 'Registration is not available right now.' }, { status: 503 });

  const { data: row, error } = await service
    .from('messaging_registrations')
    .select('user_id, status, business, use_case, provider_brand_id, provider_campaign_id')
    .eq('user_id', user.id).maybeSingle();
  if (error || !row) return NextResponse.json({ error: 'Save both parts of the form first.' }, { status: 400 });
  if (!SENDABLE.has(row.status as string)) return NextResponse.json({ error: 'Your registration is already in review.' }, { status: 409 });

  const business = cleanBusiness(row.business);
  const useCase = cleanUseCase(row.use_case);
  if (Object.keys(businessProblems(business)).length || Object.keys(problemsInUseCase(useCase)).length) {
    return NextResponse.json({ error: 'Some details are missing. Save both parts of the form first.' }, { status: 400 });
  }
  if (business.entityType === 'SOLE_PROPRIETOR') {
    return NextResponse.json({ error: 'Registration for sole proprietors is not open yet. Businesses with an EIN can register now.' }, { status: 400 });
  }

  // Claim the row first so a double click cannot send two registrations.
  const { data: claimed } = await service.from('messaging_registrations')
    .update({ status: 'brand_pending', status_reason: null, submitted_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('user_id', user.id).eq('status', row.status).select('user_id').maybeSingle();
  if (!claimed) return NextResponse.json({ error: 'Your registration is already in review.' }, { status: 409 });

  const next = await submitRegistration(row as never, business, useCase);
  await service.from('messaging_registrations')
    .update({ status: next.status, status_reason: next.reason, updated_at: new Date().toISOString(), ...(next.patch ?? {}) })
    .eq('user_id', user.id);
  return NextResponse.json({ ok: next.reason === null, status: next.status, reason: next.reason });
}
