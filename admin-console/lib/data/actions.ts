'use server';

/**
 * Console mutations. Every action re-checks the founder session
 * (adminContext) before touching data: server actions are reachable by
 * direct POST, so the proxy and layout checks alone are not enough.
 */
import { revalidatePath } from 'next/cache';
import { forget } from '@/lib/data/soft';
import { adminContext, writeError, type ActionResult } from '@/lib/data/db';
import { appendNote, isReminderOutcome, isSnoozeKey, parseCustomSnooze, reminderOutcomePlan, snoozeUntil } from '@/lib/logic/snooze';
import { isLeadStatus, parseMonth, parseUsd, safeLink, slugify, uniqueSlug } from '@/lib/logic/helpers';
import { SECTION_FOLDERS, type SectionFolderSlug } from '@/lib/logic/sections';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function str(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function refresh() {
  // The shell (pills, reminders bar, revenue band) lives in the layout.
  forget('dashboard:');
  revalidatePath('/', 'layout');
}

// ─── Reminders ─────────────────────────────────────────────────────────

export async function createReminder(input: {
  title: string;
  dueAt: string;
  link?: string;
  notes?: string;
}): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx.ok) return { ok: false, error: ctx.error };
  const title = str(input.title, 300);
  if (!title) return { ok: false, error: 'Add a title.' };
  const due = Date.parse(String(input.dueAt ?? ''));
  if (!Number.isFinite(due)) return { ok: false, error: 'Pick a due date and time.' };
  const { data, error } = await ctx.db
    .from('admin_reminders')
    .insert({
      title,
      due_at: new Date(due).toISOString(),
      link: safeLink(input.link),
      notes: str(input.notes, 5000) || null,
    })
    .select('id')
    .single();
  if (error) return { ok: false, error: writeError(error, 'admin_reminders') };
  refresh();
  return { ok: true, id: (data as { id: string }).id };
}

export async function updateReminder(
  id: string,
  input: { title: string; dueAt: string; link?: string; notes?: string },
): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx.ok) return { ok: false, error: ctx.error };
  if (!UUID.test(id)) return { ok: false, error: 'Unknown reminder.' };
  const title = str(input.title, 300);
  const due = Date.parse(String(input.dueAt ?? ''));
  if (!title || !Number.isFinite(due)) return { ok: false, error: 'Title and due date are required.' };
  const { error } = await ctx.db
    .from('admin_reminders')
    .update({
      title,
      due_at: new Date(due).toISOString(),
      snoozed_until: null,
      link: safeLink(input.link),
      notes: str(input.notes, 5000) || null,
    })
    .eq('id', id);
  if (error) return { ok: false, error: writeError(error, 'admin_reminders') };
  refresh();
  return { ok: true, id };
}

export async function completeReminder(id: string): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx.ok) return { ok: false, error: ctx.error };
  if (!UUID.test(id)) return { ok: false, error: 'Unknown reminder.' };
  const { error } = await ctx.db
    .from('admin_reminders')
    .update({ done_at: new Date().toISOString(), snoozed_until: null })
    .eq('id', id);
  if (error) return { ok: false, error: writeError(error, 'admin_reminders') };
  refresh();
  return { ok: true, id };
}

export async function reopenReminder(id: string): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx.ok) return { ok: false, error: ctx.error };
  if (!UUID.test(id)) return { ok: false, error: 'Unknown reminder.' };
  const { error } = await ctx.db.from('admin_reminders').update({ done_at: null }).eq('id', id);
  if (error) return { ok: false, error: writeError(error, 'admin_reminders') };
  refresh();
  return { ok: true, id };
}

/** `option` is a snooze key (1h … 1y) or "custom" with `customAt` (ISO / datetime-local). */
export async function snoozeReminder(id: string, option: string, customAt?: string): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx.ok) return { ok: false, error: ctx.error };
  if (!UUID.test(id)) return { ok: false, error: 'Unknown reminder.' };
  const now = Date.now();
  const until = isSnoozeKey(option) ? snoozeUntil(option, now) : option === 'custom' ? parseCustomSnooze(customAt, now) : null;
  if (until == null) return { ok: false, error: 'Pick a time in the future.' };
  const { error } = await ctx.db
    .from('admin_reminders')
    .update({ snoozed_until: new Date(until).toISOString() })
    .eq('id', id);
  if (error) return { ok: false, error: writeError(error, 'admin_reminders') };
  refresh();
  return { ok: true, id };
}

/** Quick meeting outcomes on the reminders bar: late, no show, after demo, demo. */
export async function reminderOutcome(id: string, outcome: string): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx.ok) return { ok: false, error: ctx.error };
  if (!UUID.test(id)) return { ok: false, error: 'Unknown reminder.' };
  if (!isReminderOutcome(outcome)) return { ok: false, error: 'Unknown outcome.' };
  const { data, error: readErr } = await ctx.db.from('admin_reminders').select('id, title, notes, link').eq('id', id).single();
  if (readErr || !data) return { ok: false, error: readErr ? writeError(readErr, 'admin_reminders') : 'Unknown reminder.' };
  const row = data as { id: string; title: string; notes: string | null; link: string | null };
  const now = Date.now();
  const plan = reminderOutcomePlan(outcome, row.title, now);
  const patch: Record<string, unknown> = { notes: appendNote(row.notes, plan.note) };
  if (plan.complete) {
    patch.done_at = new Date(now).toISOString();
    patch.snoozed_until = null;
  } else if (plan.snoozeUntil) patch.snoozed_until = new Date(plan.snoozeUntil).toISOString();
  const { error } = await ctx.db.from('admin_reminders').update(patch).eq('id', id);
  if (error) return { ok: false, error: writeError(error, 'admin_reminders') };
  if (plan.followUp) {
    const { error: insErr } = await ctx.db
      .from('admin_reminders')
      .insert({ title: plan.followUp.title, due_at: new Date(plan.followUp.dueAt).toISOString(), link: row.link });
    if (insErr) return { ok: false, error: writeError(insErr, 'admin_reminders') };
  }
  refresh();
  return { ok: true, id };
}

export async function deleteReminder(id: string): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx.ok) return { ok: false, error: ctx.error };
  if (!UUID.test(id)) return { ok: false, error: 'Unknown reminder.' };
  const { error } = await ctx.db.from('admin_reminders').delete().eq('id', id);
  if (error) return { ok: false, error: writeError(error, 'admin_reminders') };
  refresh();
  return { ok: true };
}

// ─── Knowledge base ────────────────────────────────────────────────────

async function takenSlugs(
  db: Extract<Awaited<ReturnType<typeof adminContext>>, { ok: true }>['db'],
  table: 'admin_kb_folders' | 'admin_kb_docs',
  base: string,
  exceptId?: string,
): Promise<string[]> {
  let q = db.from(table).select('id, slug').like('slug', `${base}%`).limit(1000);
  if (exceptId) q = q.neq('id', exceptId);
  const { data } = await q;
  return ((data ?? []) as { slug: string }[]).map((r) => r.slug);
}

export async function createKbFolder(name: string): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx.ok) return { ok: false, error: ctx.error };
  const clean = str(name, 120);
  if (!clean) return { ok: false, error: 'Name the folder.' };
  const base = slugify(clean, 80);
  const slug = uniqueSlug(base, await takenSlugs(ctx.db, 'admin_kb_folders', base), 80);
  const { data, error } = await ctx.db.from('admin_kb_folders').insert({ name: clean, slug }).select('id').single();
  if (error) return { ok: false, error: writeError(error, 'admin_kb_folders') };
  refresh();
  return { ok: true, id: (data as { id: string }).id };
}

export async function renameKbFolder(id: string, name: string): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx.ok) return { ok: false, error: ctx.error };
  const clean = str(name, 120);
  if (!UUID.test(id) || !clean) return { ok: false, error: 'Name the folder.' };
  const { error } = await ctx.db.from('admin_kb_folders').update({ name: clean }).eq('id', id);
  if (error) return { ok: false, error: writeError(error, 'admin_kb_folders') };
  refresh();
  return { ok: true, id };
}

/** Deletes the folder only; its documents move to "Unfiled" (FK on delete set null). */
export async function deleteKbFolder(id: string): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx.ok) return { ok: false, error: ctx.error };
  if (!UUID.test(id)) return { ok: false, error: 'Unknown folder.' };
  const { error } = await ctx.db.from('admin_kb_folders').delete().eq('id', id);
  if (error) return { ok: false, error: writeError(error, 'admin_kb_folders') };
  refresh();
  return { ok: true };
}

export async function saveKbDoc(input: {
  id?: string | null;
  title: string;
  folderId?: string | null;
  bodyMd: string;
}): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx.ok) return { ok: false, error: ctx.error };
  const title = str(input.title, 200);
  if (!title) return { ok: false, error: 'Add a title.' };
  const body = typeof input.bodyMd === 'string' ? input.bodyMd.slice(0, 200_000) : '';
  const folderId = input.folderId && UUID.test(input.folderId) ? input.folderId : null;
  const id = input.id && UUID.test(input.id) ? input.id : null;

  const base = slugify(title, 120);
  const slug = uniqueSlug(base, await takenSlugs(ctx.db, 'admin_kb_docs', base, id ?? undefined), 120);

  if (id) {
    const { error } = await ctx.db
      .from('admin_kb_docs')
      .update({ title, slug, folder_id: folderId, body_md: body })
      .eq('id', id);
    if (error) return { ok: false, error: writeError(error, 'admin_kb_docs') };
    refresh();
    return { ok: true, id };
  }
  const { data, error } = await ctx.db
    .from('admin_kb_docs')
    .insert({ title, slug, folder_id: folderId, body_md: body })
    .select('id')
    .single();
  if (error) return { ok: false, error: writeError(error, 'admin_kb_docs') };
  refresh();
  return { ok: true, id: (data as { id: string }).id };
}

export async function deleteKbDoc(id: string): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx.ok) return { ok: false, error: ctx.error };
  if (!UUID.test(id)) return { ok: false, error: 'Unknown document.' };
  const { error } = await ctx.db.from('admin_kb_docs').delete().eq('id', id);
  if (error) return { ok: false, error: writeError(error, 'admin_kb_docs') };
  refresh();
  return { ok: true };
}

/**
 * Notes for the fixed sections (Social media, Outbound, Personal development):
 * a KB doc in that section's folder, creating the folder on first use.
 */
export async function createSectionNote(section: SectionFolderSlug, title: string, bodyMd: string): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx.ok) return { ok: false, error: ctx.error };
  if (typeof section !== 'string' || !Object.hasOwn(SECTION_FOLDERS, section)) return { ok: false, error: 'Unknown section.' };
  const def = SECTION_FOLDERS[section];

  let folderId: string | null = null;
  const existing = await ctx.db.from('admin_kb_folders').select('id').eq('slug', section).limit(1);
  if (existing.error) return { ok: false, error: writeError(existing.error, 'admin_kb_folders') };
  folderId = ((existing.data ?? []) as { id: string }[])[0]?.id ?? null;
  if (!folderId) {
    const created = await ctx.db
      .from('admin_kb_folders')
      .insert({ name: def.name, slug: section, position: def.position })
      .select('id')
      .single();
    if (created.error) return { ok: false, error: writeError(created.error, 'admin_kb_folders') };
    folderId = (created.data as { id: string }).id;
  }
  return saveKbDoc({ title, folderId, bodyMd });
}

// ─── Website leads ─────────────────────────────────────────────────────

export async function updateLead(id: string, input: { status?: string; notes?: string }): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx.ok) return { ok: false, error: ctx.error };
  if (!UUID.test(id)) return { ok: false, error: 'Unknown lead.' };
  const patch: Record<string, unknown> = {};
  if (input.status !== undefined) {
    if (!isLeadStatus(input.status)) return { ok: false, error: 'Unknown status.' };
    patch.status = input.status;
    patch.status_updated_at = new Date().toISOString();
  }
  if (input.notes !== undefined) patch.notes = str(input.notes, 10_000) || null;
  if (Object.keys(patch).length === 0) return { ok: true, id };
  let { error } = await ctx.db.from('marketing_leads').update(patch).eq('id', id);
  // Before the admin migration: status exists but status_updated_at / notes do not.
  if (error && 'status_updated_at' in patch && input.notes === undefined) {
    ({ error } = await ctx.db.from('marketing_leads').update({ status: patch.status }).eq('id', id));
  }
  if (error) return { ok: false, error: writeError(error, 'marketing_leads') };
  refresh();
  return { ok: true, id };
}

// ─── Expenses ──────────────────────────────────────────────────────────

export async function addExpense(input: { month: string; label: string; amount: string }): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx.ok) return { ok: false, error: ctx.error };
  const month = parseMonth(input.month);
  const label = str(input.label, 120);
  const amount = parseUsd(input.amount);
  if (!month || !label || amount == null) return { ok: false, error: 'Month, label and a valid amount are required.' };
  const { data, error } = await ctx.db
    .from('admin_expenses')
    .insert({ month, label, amount_usd: amount })
    .select('id')
    .single();
  if (error) return { ok: false, error: writeError(error, 'admin_expenses') };
  refresh();
  return { ok: true, id: (data as { id: string }).id };
}

export async function deleteExpense(id: string): Promise<ActionResult> {
  const ctx = await adminContext();
  if (!ctx.ok) return { ok: false, error: ctx.error };
  if (!UUID.test(id)) return { ok: false, error: 'Unknown expense.' };
  const { error } = await ctx.db.from('admin_expenses').delete().eq('id', id);
  if (error) return { ok: false, error: writeError(error, 'admin_expenses') };
  refresh();
  return { ok: true };
}
