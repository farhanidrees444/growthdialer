import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { canAssignRole, hasPermission, roleAtLeast, type Role } from '@/lib/auth/permissions';

const MEMBER_STATUSES = new Set(['active', 'suspended']);

type RouteCtx = { params: Promise<{ id: string; userId: string }> };

async function getCallerRole(supabase: Awaited<ReturnType<typeof createClient>>, workspaceId: string, userId: string) {
  const { data } = await supabase
    .from('workspace_members')
    .select('role')
    .eq('workspace_id', workspaceId)
    .eq('user_id', userId)
    .eq('status', 'active')
    .single();
  return data?.role as Role | undefined;
}

// PATCH /api/workspaces/[id]/members/[userId] — change role or status
export async function PATCH(request: NextRequest, { params }: RouteCtx) {
  const { id, userId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const callerRole = await getCallerRole(supabase, id, user.id);
  if (!callerRole || !hasPermission(callerRole, 'CHANGE_ROLES')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  // Cannot change own role or owner's role (unless you're the owner reassigning)
  if (userId === user.id) {
    return NextResponse.json({ error: 'You cannot change your own role' }, { status: 400 });
  }

  const body = (await request.json().catch(() => null)) as { role?: unknown; status?: unknown } | null;
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
  if (body.role !== undefined && typeof body.role !== 'string') {
    return NextResponse.json({ error: 'Invalid role' }, { status: 400 });
  }
  if (body.status !== undefined && (typeof body.status !== 'string' || !MEMBER_STATUSES.has(body.status))) {
    return NextResponse.json({ error: 'Invalid status' }, { status: 400 });
  }
  const nextRole = body.role as Role | undefined;
  const nextStatus = body.status as string | undefined;
  if (!nextRole && !nextStatus) {
    return NextResponse.json({ error: 'Nothing to update' }, { status: 400 });
  }

  if (nextRole === 'owner') {
    return NextResponse.json({ error: 'Owner role cannot be assigned via this endpoint' }, { status: 403 });
  }

  if (nextRole && !canAssignRole(callerRole, nextRole)) {
    return NextResponse.json({ error: 'You cannot assign that role' }, { status: 403 });
  }

  const { data: targetMember } = await supabase
    .from('workspace_members')
    .select('role')
    .eq('workspace_id', id)
    .eq('user_id', userId)
    .single();

  if (!targetMember) {
    return NextResponse.json({ error: 'Member not found' }, { status: 404 });
  }

  if (targetMember.role === 'owner') {
    return NextResponse.json({ error: 'Cannot change the workspace owner role' }, { status: 403 });
  }

  // Non-owners may only manage members ranked strictly below themselves
  // (e.g. an admin cannot demote or suspend another admin).
  if (callerRole !== 'owner' && roleAtLeast(targetMember.role as string, callerRole)) {
    return NextResponse.json({ error: 'You cannot change this member' }, { status: 403 });
  }

  const patch: Record<string, unknown> = {};
  if (nextRole) patch.role = nextRole;
  if (nextStatus) patch.status = nextStatus;

  const { error } = await supabase
    .from('workspace_members')
    .update(patch)
    .eq('workspace_id', id)
    .eq('user_id', userId);

  if (error) {
    console.error('[workspace-members] role update failed:', error.message);
    return NextResponse.json({ error: 'Could not update member' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

// DELETE /api/workspaces/[id]/members/[userId] — remove member
export async function DELETE(_request: NextRequest, { params }: RouteCtx) {
  const { id, userId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const callerRole = await getCallerRole(supabase, id, user.id);
  // Allow self-removal (leaving workspace) or admin/owner removal
  const isSelf = userId === user.id;
  if (!callerRole || (!isSelf && !hasPermission(callerRole, 'REMOVE_MEMBERS'))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  // Cannot remove the workspace owner
  const { data: ws } = await supabase.from('workspaces').select('owner_id').eq('id', id).single();
  if (ws?.owner_id === userId) {
    return NextResponse.json({ error: 'Cannot remove the workspace owner' }, { status: 400 });
  }

  const { error } = await supabase
    .from('workspace_members')
    .delete()
    .eq('workspace_id', id)
    .eq('user_id', userId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
