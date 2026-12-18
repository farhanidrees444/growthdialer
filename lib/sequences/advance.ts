import type { SupabaseClient } from '@supabase/supabase-js';
import { isLeadDnc } from '@/lib/compliance/dial-rules';

/** After a call disposition, advance active sequence enrollment to next step. */
export async function advanceSequenceAfterCall(
  supabase: SupabaseClient,
  userId: string,
  leadId: string,
): Promise<void> {
  // Enrollments are owned by the user who enrolled the lead (workspaces were
  // removed; enrollments never get a workspace_id), so match on enrolled_by.
  // A lead can sit in more than one sequence: advance the oldest active one.
  const { data: enrollments } = await supabase
    .from('sequence_enrollments')
    .select('id, sequence_id, current_step_index')
    .eq('enrolled_by', userId)
    .eq('lead_id', leadId)
    .eq('status', 'active')
    .order('next_action_at', { ascending: true })
    .limit(1);
  const enrollment = enrollments?.[0];

  if (!enrollment) return;

  const { data: steps } = await supabase
    .from('sequence_steps')
    .select('step_type, wait_days, step_order')
    .eq('sequence_id', enrollment.sequence_id)
    .order('step_order', { ascending: true });

  if (!steps?.length) return;

  const current = steps[enrollment.current_step_index];
  if (!current || current.step_type !== 'call') return;

  const now = new Date();

  // Compliance: if the lead is now Do-Not-Call (e.g. this disposition), stop
  // the sequence instead of queueing more call steps.
  const { data: lead } = await supabase
    .from('leads')
    .select('dnc, status')
    .eq('id', leadId)
    .maybeSingle();
  if (isLeadDnc(lead)) {
    await supabase
      .from('sequence_enrollments')
      .update({ status: 'removed', updated_at: now.toISOString() })
      .eq('id', enrollment.id);
    return;
  }

  const nextIndex = enrollment.current_step_index + 1;
  const nextStep = steps[nextIndex];

  if (!nextStep) {
    await supabase
      .from('sequence_enrollments')
      .update({ status: 'completed', updated_at: now.toISOString() })
      .eq('id', enrollment.id);
    return;
  }

  const waitMs = nextStep.step_type === 'wait' ? nextStep.wait_days * 86400000 : 0;
  const nextActionAt = new Date(now.getTime() + waitMs).toISOString();

  await supabase
    .from('sequence_enrollments')
    .update({
      current_step_index: nextIndex,
      next_action_at: nextActionAt,
      updated_at: now.toISOString(),
    })
    .eq('id', enrollment.id);
}
