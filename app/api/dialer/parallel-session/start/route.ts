import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import { hasPermission } from '@/lib/auth/permissions';
import { assertUserCanPlaceCalls } from '@/lib/billing/workspace-billing-gate';
import { apiUnauthorized } from '@/lib/api/errors';
import type { DialerQueueConfig } from '@/lib/dialer/queue-query';
import { CallerIdCapError, LinesFullError, UncheckedError, dialParallelBatch } from '@/lib/parallel-dial/dial-batch';
import { clampParallelLines } from '@/lib/parallel-dial/architecture';
import { closeLine, closeSessionLine, ensureLine, lineOf } from '@/lib/parallel-dial/line';
import type { ParallelDialSession } from '@/lib/parallel-dial/types';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { planOf } from '@/lib/v2/plan-server';
import { allows, plansWith } from '@/lib/v2/plan';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return apiUnauthorized();
    const rateLimited = await enforceRateLimit(request, 'dialerSessionStart', user.id);
    if (rateLimited) return rateLimited;

    const body = await request.json().catch(() => ({})) as {
      lines_count?: number;
      amd_enabled?: boolean;
      vm_drop_enabled?: boolean;
      workspace_id?: string;
      queue_config?: DialerQueueConfig;
      auto_dial?: boolean;
      /** Made by the browser, so it knows its own line when it rings. */
      line_key?: string;
    };

    // Several lines at once is the parallel dialer, which the plan must include.
    const { limits } = await planOf(supabase, user.id);
    if (clampParallelLines(body.lines_count) > 1 && !allows(limits, 'parallel')) {
      return NextResponse.json({ error: `The parallel dialer is part of the ${plansWith('parallel')} plan.`, code: 'PLAN' }, { status: 403 });
    }
    const lines_count = Math.min(clampParallelLines(body.lines_count), limits.lines);

    // A picked list must never fall back to the whole queue.
    const onlyIds: unknown = body.queue_config?.onlyIds;
    if (onlyIds !== undefined && !(Array.isArray(onlyIds) && onlyIds.length > 0 && onlyIds.length <= 500
      && onlyIds.every((id) => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)))) {
      return NextResponse.json({ error: 'Pick the leads again, then start.' }, { status: 400 });
    }

    const access = await requireWorkspaceFromRequest(request, supabase, user.id, { body });
    if (isWorkspaceError(access)) return access;
    if (!hasPermission(access.role, 'MAKE_CALLS')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const billingBlock = await assertUserCanPlaceCalls(supabase, user.id, user);
    if (billingBlock) return billingBlock;

    const { data: old } = await supabase
      .from('parallel_dial_sessions')
      .update({ status: 'ended', ended_at: new Date().toISOString() })
      .eq('user_id', user.id)
      .in('status', ['active', 'paused', 'dialing', 'connected', 'disposition'])
      .select('queue_config');
    for (const s of old ?? []) await closeLine(lineOf(s));

    const { data: session, error } = await supabase
      .from('parallel_dial_sessions')
      .insert({
        user_id: user.id,
        lines_count,
        amd_enabled: body.amd_enabled ?? false,
        vm_drop_enabled: body.vm_drop_enabled ?? false,
        queue_config: body.queue_config ?? { tab: 'queue', sort: 'priority' },
        status: 'active',
      })
      .select('*')
      .single();

    if (error || !session) {
      console.error('[parallel-session/start]', error);
      return NextResponse.json({ error: 'Could not create session' }, { status: 500 });
    }

    // Your line and the first calls start together. The line is up before most people reach their phone.
    const line = ensureLine(supabase, session, body.line_key);
    let legs: unknown[] = [];
    let full = false;
    if (body.auto_dial !== false) {
      try {
        const batch = await dialParallelBatch(
          supabase,
          session as ParallelDialSession,
          user.id,
        );
        legs = batch.legs;
        full = batch.full === true;
      } catch (err) {
        if (!(err instanceof CallerIdCapError || err instanceof LinesFullError || err instanceof UncheckedError)) throw err;
        await supabase
          .from('parallel_dial_sessions')
          .update({ status: 'ended', ended_at: new Date().toISOString() })
          .eq('id', session.id);
        if (await line) await closeSessionLine(supabase, session.id);
        return NextResponse.json({ error: err.message, code: err.code }, { status: 429 });
      }
    }

    const lineOpen = await line;
    if (legs.length === 0 && lineOpen) await closeSessionLine(supabase, session.id);
    const { data: refreshed } = await supabase
      .from('parallel_dial_sessions')
      .select('*')
      .eq('id', session.id)
      .single();

    return NextResponse.json({
      session: refreshed ?? session,
      legs,
      full,
      line: lineOpen && legs.length > 0,
    });
  } catch (err) {
    console.error('[parallel-session/start]', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
