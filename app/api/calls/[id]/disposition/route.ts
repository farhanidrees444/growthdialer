import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';
import { isCallAccessError, requireCallAccess } from '@/lib/auth/call-access';
import { apiUnauthorized, parseJsonBody } from '@/lib/api/errors';
import { dispositionRequestSchema } from '@/lib/validations';
import { getWorkspaceDispositions, dispositionMeta, isValidWorkspaceDisposition } from '@/lib/dispositions/workspace';
import { logCallToHubspot } from '@/lib/integrations/hubspot';
import { advanceSequenceAfterCall } from '@/lib/sequences/advance';
import { emitCallWebhooks } from '@/lib/webhooks/outgoing';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return apiUnauthorized();

    const rawBody = await request.json();
    const parsed = parseJsonBody(rawBody, dispositionRequestSchema);
    if (!parsed.ok) return parsed.response;
    const { disposition, notes, callback_at, meeting_at } = parsed.data;

    const userId = user.id;
    const access = await requireWorkspaceFromRequest(request, supabase, user.id, { body: rawBody });
    if (isWorkspaceError(access)) return access;

    const valid = await isValidWorkspaceDisposition(supabase, userId, disposition);
    if (!valid) {
      return NextResponse.json({ error: 'Invalid disposition' }, { status: 400 });
    }

    const dispositions = await getWorkspaceDispositions(supabase, userId);
    const meta = dispositionMeta(dispositions, disposition);

    const call = await requireCallAccess(
      supabase,
      { id },
      access,
      user.id,
      'control',
    );
    if (isCallAccessError(call)) return call;

    const leadStatus = meta?.lead_status ?? 'contacted';
    const now = new Date().toISOString();

    const { data: callMeta } = await supabase
      .from('calls')
      .select('duration_seconds, direction, ended_at')
      .eq('id', id)
      .single();

    const callUpdate: Record<string, unknown> = {
      disposition,
      disposition_notes: notes ?? null,
      notes: notes ?? null,
      updated_at: now,
    };
    // Dashboard Recent Calls filters on ended_at — set when rep dispositions before hangup webhook.
    if (!callMeta?.ended_at) {
      callUpdate.ended_at = now;
      callUpdate.status = 'completed';
    }
    await supabase.from('calls').update(callUpdate).eq('id', id);

    let leadName: string | null = null;
    let leadPhone: string | null = null;

    if (call.lead_id) {
      const { data: currentLead } = await supabase
        .from('leads')
        .select('notes, call_attempts, name, phone, status, disposition')
        .eq('id', call.lead_id)
        .eq('user_id', userId)
        .single();

      leadName = currentLead?.name ?? null;
      leadPhone = currentLead?.phone ?? null;

      let updatedNotes: string | null = currentLead?.notes ?? null;
      if (notes && notes.trim()) {
        const label = meta?.label ?? disposition.replace(/_/g, ' ');
        const stamp = new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
        const entry = `[${stamp} · ${label}] ${notes.trim()}`;
        updatedNotes = updatedNotes ? `${updatedNotes}\n${entry}` : entry;
      }

      const keepsInterest = currentLead?.disposition === 'interested' && (disposition === 'voicemail' || disposition === 'gatekeeper');
      const isFirstDisposition = !call.disposition;
      const leadUpdate: Record<string, unknown> = {
        status: keepsInterest ? currentLead?.status ?? leadStatus : leadStatus,
        // Kept next to the status: the status alone cannot say "interested". Reaching only a voicemail or a gatekeeper later does not take that back.
        ...(keepsInterest ? {} : { disposition }),
        last_called_at: now,
        ...(isFirstDisposition
          ? { call_attempts: (currentLead?.call_attempts ?? 0) + 1 }
          : {}),
        ...(updatedNotes !== null ? { notes: updatedNotes } : {}),
        ...(meta?.sets_dnc ? { dnc: true } : {}),
        ...(meta?.triggers_callback && callback_at ? { callback_at } : {}),
        ...(meta?.triggers_meeting && meeting_at ? { meeting_at } : {}),
      };

      if (disposition === 'wrong_number') {
        leadUpdate.status = 'wrong_number';
      }

      await supabase
        .from('leads')
        .update(leadUpdate)
        .eq('id', call.lead_id)
        .eq('user_id', userId);

      const activitySummary = buildActivitySummary(meta?.label ?? disposition, notes);
      void supabase.from('lead_activities').insert({
        lead_id: call.lead_id,
        user_id: user.id,
        call_id: id,
        type: 'call',
        disposition,
        notes: activitySummary,
        created_at: now,
      });

      void advanceSequenceAfterCall(supabase, userId, call.lead_id);

      if (currentLead?.phone) {
        void logCallToHubspot(supabase, {
          workspaceId: userId,
          userId: user.id,
          leadPhone: currentLead.phone,
          leadName: currentLead.name ?? 'Lead',
          disposition,
          notes,
          durationSeconds: callMeta?.duration_seconds ?? undefined,
          direction: callMeta?.direction ?? 'outbound',
        });
      }
    }

    const webhookEvents: Array<'disposition_set' | 'call_completed' | 'meeting_booked'> = [
      'disposition_set',
      'call_completed',
    ];
    if (meeting_at) webhookEvents.push('meeting_booked');
    emitCallWebhooks(call.user_id, webhookEvents, {
      call_id: id,
      lead_id: call.lead_id ?? null,
      disposition,
      notes: notes ?? null,
      duration_seconds: callMeta?.duration_seconds ?? null,
      direction: callMeta?.direction ?? 'outbound',
      lead_name: leadName,
      lead_phone: leadPhone,
      meeting_at: meeting_at ?? null,
      callback_at: callback_at ?? null,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[calls/disposition]', err);
    return NextResponse.json({ error: 'Failed to save disposition' }, { status: 500 });
  }
}

function buildActivitySummary(label: string, notes?: string): string {
  const base = label || 'Call logged';
  return notes?.trim() ? `${base}: ${notes.trim()}` : base;
}
