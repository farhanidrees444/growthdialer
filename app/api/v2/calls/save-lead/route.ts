import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isWorkspaceError, requireWorkspaceFromRequest } from '@/lib/auth/workspace-access';

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/**
 * Save the other person on a call as a lead and attach the call to that lead.
 * If the number already belongs to a lead, the call is attached to it instead.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const access = await requireWorkspaceFromRequest(request, supabase, user.id, { permission: 'CREATE_LEADS', body });
  if (isWorkspaceError(access)) return access;

  const callId = clean(body.callId, 40);
  const name = clean(body.name, 120);
  const company = clean(body.company, 120);
  if (!/^[0-9a-f-]{36}$/i.test(callId)) return NextResponse.json({ error: 'Call not found' }, { status: 404 });
  if (!name) return NextResponse.json({ error: 'Enter a name for this lead.' }, { status: 400 });

  const { data: call } = await supabase
    .from('calls')
    .select('id, direction, from_number, to_number, lead_id')
    .eq('id', callId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (!call) return NextResponse.json({ error: 'Call not found' }, { status: 404 });

  const phone = String((call.direction === 'inbound' ? call.from_number : call.to_number) ?? '').trim();
  if (!/^\+[1-9]\d{6,14}$/.test(phone)) {
    return NextResponse.json({ error: 'This caller hid their number, so it cannot be saved as a lead.' }, { status: 400 });
  }

  const { data: existing } = await supabase
    .from('leads')
    .select('id, name')
    .eq('user_id', user.id)
    .eq('phone', phone)
    .is('deleted_at', null)
    .limit(1)
    .maybeSingle();

  let leadId = existing?.id as string | undefined;
  let leadName = (existing?.name as string | undefined) ?? name;
  if (!leadId) {
    const now = new Date().toISOString();
    const { data: created, error } = await supabase
      .from('leads')
      .insert({
        user_id: user.id, name, phone, company: company || undefined,
        tags: [], source: 'manual', status: 'contacted', created_at: now, updated_at: now,
      })
      .select('id, name')
      .single();
    if (error || !created) {
      console.error('[v2/save-lead] create failed:', error?.message);
      return NextResponse.json({ error: 'We could not save this lead. Try again.' }, { status: 500 });
    }
    leadId = created.id as string;
    leadName = created.name as string;
  }

  // Attach this call, and earlier calls with this number (made or received) that have no lead yet.
  await supabase.from('calls').update({ lead_id: leadId }).eq('id', call.id).eq('user_id', user.id);
  await supabase.from('calls').update({ lead_id: leadId }).eq('user_id', user.id).eq('direction', 'outbound').eq('to_number', phone).is('lead_id', null);
  await supabase.from('calls').update({ lead_id: leadId }).eq('user_id', user.id).eq('direction', 'inbound').eq('from_number', phone).is('lead_id', null);

  return NextResponse.json({ leadId, name: leadName, existed: Boolean(existing) });
}
