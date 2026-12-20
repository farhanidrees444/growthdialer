import { NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { hasPermission } from '@/lib/auth/permissions';
import type { WorkspaceAccess } from '@/lib/auth/workspace-access';

export interface CallRow {
  id: string;
  user_id: string;
  workspace_id: string | null;
  telnyx_call_id?: string | null;
  telnyx_session_id?: string | null;
  telnyx_webrtc_leg_id?: string | null;
  from_number?: string | null;
  to_number?: string | null;
  lead_id?: string | null;
  disposition?: string | null;
  direction?: string | null;
  status?: string | null;
  answered_at?: string | null;
}

export type CallLookup = { id?: string; telnyxCallId?: string };

export function isCallAccessError(
  result: CallRow | NextResponse,
): result is NextResponse {
  return result instanceof NextResponse;
}

export function callBelongsToUser(
  call: { user_id: string },
  userId: string,
): boolean {
  return call.user_id === userId;
}

/** @deprecated Use callBelongsToUser */
export function callBelongsToWorkspace(
  call: { workspace_id: string | null; user_id: string },
  _workspaceId: string | null,
  userId: string,
): boolean {
  return callBelongsToUser(call, userId);
}

export function canViewTeamCalls(access: WorkspaceAccess): boolean {
  return (
    hasPermission(access.role, 'VIEW_ALL_CALLS')
    || hasPermission(access.role, 'VIEW_TEAM_ANALYTICS')
    || hasPermission(access.role, 'VIEW_ALL_RECORDINGS')
  );
}

/** PostgREST OR filter: user's own calls */
export function ownCallsOrFilter(_workspaceId: string | null, userId: string): string {
  return `user_id.eq.${userId}`;
}

export async function findCall(
  supabase: SupabaseClient,
  lookup: CallLookup,
): Promise<CallRow | null> {
  if (!lookup.id && !lookup.telnyxCallId) return null;

  let query = supabase
    .from('calls')
    .select('id, user_id, workspace_id, telnyx_call_id, telnyx_session_id, telnyx_webrtc_leg_id, from_number, to_number, lead_id, disposition, direction, status, answered_at');

  if (lookup.id && lookup.telnyxCallId) {
    query = query.or(`id.eq.${lookup.id},telnyx_call_id.eq.${lookup.telnyxCallId},telnyx_webrtc_leg_id.eq.${lookup.telnyxCallId}`);
  } else if (lookup.id) {
    query = query.eq('id', lookup.id);
  } else {
    query = query.or(`telnyx_call_id.eq.${lookup.telnyxCallId},telnyx_webrtc_leg_id.eq.${lookup.telnyxCallId}`);
  }

  const { data } = await query.maybeSingle();
  return (data as CallRow | null) ?? null;
}

export async function requireCallAccess(
  supabase: SupabaseClient,
  lookup: CallLookup,
  access: WorkspaceAccess,
  userId: string,
  mode: 'read' | 'control',
): Promise<CallRow | NextResponse> {
  const call = await findCall(supabase, lookup);
  if (!call) {
    return NextResponse.json({ error: 'Call not found' }, { status: 404 });
  }

  if (!callBelongsToUser(call, userId)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (mode === 'control') {
    if (call.user_id !== userId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    return call;
  }

  if (canViewTeamCalls(access)) return call;
  if (call.user_id !== userId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  return call;
}
