import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import { canSubmitRegistration, refreshRegistration } from '@/lib/v2/texting-provider';
import { businessProblems, cleanBusiness, cleanUseCase, problemsInUseCase } from '@/lib/v2/messaging-form';

const EDITABLE = new Set(['draft', 'ready', 'brand_failed', 'rejected']);
const missingTable = (code?: string) => code === '42P01' || code === 'PGRST205';

async function signedIn(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { fail: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) } as const;
  const access = await requireWorkspaceFromRequest(request, supabase, user.id);
  if (isWorkspaceError(access)) return { fail: access } as const;
  return { supabase, userId: user.id } as const;
}

/** The user's text messaging registration, or an empty draft. */
export async function GET(request: NextRequest) {
  const ctx = await signedIn(request);
  if ('fail' in ctx) return ctx.fail;

  const first = await ctx.supabase
    .from('messaging_registrations')
    .select('status, business, use_case, status_reason, submitted_at, approved_at')
    .eq('user_id', ctx.userId)
    .maybeSingle();
  const error = first.error;
  let data = first.data;

  // While in review, ask where it stands and store any change.
  if (data && (data.status === 'brand_pending' || data.status === 'campaign_pending')) {
    const service = createServiceClient();
    const { data: full } = service
      ? await service.from('messaging_registrations').select('user_id, status, business, use_case, provider_brand_id, provider_campaign_id').eq('user_id', ctx.userId).maybeSingle()
      : { data: null };
    if (service && full) {
      const next = await refreshRegistration(full as never, cleanBusiness(full.business), cleanUseCase(full.use_case), service);
      if (next) {
        await service.from('messaging_registrations')
          .update({ status: next.status, status_reason: next.reason, updated_at: new Date().toISOString(), ...(next.patch ?? {}) })
          .eq('user_id', ctx.userId);
        data = { ...data, status: next.status, status_reason: next.reason };
      }
    }
  }
  if (error) {
    if (missingTable(error.code)) return NextResponse.json({ available: false });
    console.error('[v2/messaging] load failed:', error.message);
    return NextResponse.json({ error: 'Could not load your messaging setup' }, { status: 500 });
  }

  const business = cleanBusiness(data?.business);
  const useCase = cleanUseCase(data?.use_case);
  return NextResponse.json({
    available: true,
    status: (data?.status as string | undefined) ?? 'draft',
    started: Boolean(data),
    business, useCase,
    businessDone: Boolean(data) && Object.keys(businessProblems(business)).length === 0,
    useCaseDone: Boolean(data) && Object.keys(problemsInUseCase(useCase)).length === 0,
    canSubmit: canSubmitRegistration(ctx.userId),
    reason: (data?.status_reason as string | null | undefined) ?? null,
    submittedAt: (data?.submitted_at as string | null | undefined) ?? null,
  });
}

/** Save one part of the form. `part` is 'business' or 'useCase'. */
export async function POST(request: NextRequest) {
  const ctx = await signedIn(request);
  if ('fail' in ctx) return ctx.fail;
  const body = (await request.json().catch(() => null)) as { part?: string; business?: unknown; useCase?: unknown } | null;
  if (body?.part !== 'business' && body?.part !== 'useCase') return NextResponse.json({ error: 'Unknown form part.' }, { status: 400 });

  const service = createServiceClient();
  if (!service) return NextResponse.json({ error: 'Messaging setup is not available right now.' }, { status: 503 });

  const { data: row, error: readError } = await service
    .from('messaging_registrations').select('status, business, use_case').eq('user_id', ctx.userId).maybeSingle();
  if (readError) {
    if (missingTable(readError.code)) return NextResponse.json({ error: 'Messaging setup is not available yet.' }, { status: 503 });
    console.error('[v2/messaging] read failed:', readError.message);
    return NextResponse.json({ error: 'Could not save. Try again.' }, { status: 500 });
  }
  if (row && !EDITABLE.has(row.status as string)) {
    return NextResponse.json({ error: 'Your registration is already submitted and cannot be changed while it is in review.' }, { status: 409 });
  }

  const business = body.part === 'business' ? cleanBusiness(body.business) : cleanBusiness(row?.business);
  const useCase = body.part === 'useCase' ? cleanUseCase(body.useCase) : cleanUseCase(row?.use_case);
  const problems = body.part === 'business' ? businessProblems(business) : problemsInUseCase(useCase);
  if (Object.keys(problems).length > 0) return NextResponse.json({ error: 'Some fields need fixing.', problems }, { status: 400 });

  const complete = Object.keys(businessProblems(business)).length === 0 && Object.keys(problemsInUseCase(useCase)).length === 0;
  // A rejected application stays marked rejected until it is sent again.
  const kept = row?.status === 'brand_failed' || row?.status === 'rejected' ? (row.status as string) : null;
  const { error } = await service.from('messaging_registrations').upsert({
    user_id: ctx.userId, business, use_case: useCase,
    status: kept ?? (complete ? 'ready' : 'draft'),
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id' });
  if (error) {
    console.error('[v2/messaging] save failed:', error.message);
    return NextResponse.json({ error: 'Could not save. Try again.' }, { status: 500 });
  }
  return NextResponse.json({ ok: true, complete });
}
