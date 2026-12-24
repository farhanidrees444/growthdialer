import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { apiUnauthorized, apiForbidden } from '@/lib/api/errors';
import { assertUserCanPlaceCalls } from '@/lib/billing/workspace-billing-gate';
import { CallerIdCapError, LinesFullError, UncheckedError, dialParallelBatch } from '@/lib/parallel-dial/dial-batch';
import type { DialerQueueConfig } from '@/lib/dialer/queue-query';
import { ensureLine } from '@/lib/parallel-dial/line';
import type { ParallelDialSession } from '@/lib/parallel-dial/types';
import { enforceRateLimit } from '@/lib/security/rate-limit';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return apiUnauthorized();
    const rateLimited = await enforceRateLimit(request, 'dialerBatch', user.id);
    if (rateLimited) return rateLimited;

    const body = await request.json().catch(() => ({})) as {
      exclude_lead_ids?: string[];
      queue_config?: DialerQueueConfig;
      line_key?: string;
    };

    const { data: session } = await supabase
      .from('parallel_dial_sessions')
      .select('*')
      .eq('id', id)
      .eq('user_id', user.id)
      .maybeSingle();

    if (!session) return apiForbidden('Session not found');
    if (!['active', 'paused'].includes(session.status)) {
      return NextResponse.json({ error: 'Session not ready for dialing' }, { status: 400 });
    }

    const billingBlock = await assertUserCanPlaceCalls(supabase, user.id, user);
    if (billingBlock) return billingBlock;

    const line = ensureLine(supabase, session, body.line_key);
    const { legs, leads, full } = await dialParallelBatch(
      supabase,
      session as ParallelDialSession,
      user.id,
      {
        excludeLeadIds: body.exclude_lead_ids,
        queueConfig: body.queue_config,
      },
    );

    const lineOpen = await line;
    const { data: refreshed } = await supabase
      .from('parallel_dial_sessions')
      .select('*')
      .eq('id', id)
      .single();

    return NextResponse.json({
      session: refreshed,
      legs,
      leads_dialed: leads.length,
      full: full === true,
      line: lineOpen,
    });
  } catch (err) {
    if (err instanceof CallerIdCapError || err instanceof LinesFullError || err instanceof UncheckedError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 429 });
    }
    console.error('[parallel-session/batch]', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
