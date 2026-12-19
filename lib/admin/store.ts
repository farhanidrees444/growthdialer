/**
 * Server-only readers for the admin panel's own tables and website leads.
 * Call only after the platform-admin check. Each returns a TableResult and
 * never throws, so pages keep working before the migration is run.
 */
import { cache } from 'react';
import { readTable, type TableResult } from '@/lib/admin/db';

export interface KbFolder {
  id: string;
  name: string;
  slug: string;
  position: number;
  updated_at: string;
}

export interface KbDoc {
  id: string;
  folder_id: string | null;
  title: string;
  slug: string;
  body_md: string;
  created_at: string;
  updated_at: string;
}

export type KbDocSummary = Omit<KbDoc, 'body_md'> & { body_md?: string };

export interface Reminder {
  id: string;
  title: string;
  due_at: string;
  snoozed_until: string | null;
  done_at: string | null;
  link: string | null;
  notes: string | null;
  created_at: string;
}

export interface Expense {
  id: string;
  month: string;
  label: string;
  amount_usd: number | string;
  created_at: string;
}

export interface MarketingLead {
  id: string;
  created_at: string;
  name: string;
  email: string;
  company: string;
  team_size: string | null;
  message: string;
  intent: string;
  page_url: string | null;
  referrer: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_term: string | null;
  utm_content: string | null;
  status: string | null;
  /** Present after the admin migration. */
  notes?: string | null;
}

export const listKbFolders = cache(
  (): Promise<TableResult<KbFolder>> =>
    readTable<KbFolder>('admin_kb_folders', (db) =>
      db.from('admin_kb_folders').select('id, name, slug, position, updated_at').order('position').order('name').limit(500),
    ),
);

export const listKbDocs = cache(
  (folderId: string | null = null, limit = 500): Promise<TableResult<KbDocSummary>> =>
    readTable<KbDocSummary>('admin_kb_docs', (db) => {
      let q = db
        .from('admin_kb_docs')
        .select('id, folder_id, title, slug, created_at, updated_at')
        .order('updated_at', { ascending: false })
        .limit(limit);
      if (folderId) q = q.eq('folder_id', folderId);
      return q;
    }),
);

/** Docs with bodies (for folder note pages). */
export const listKbDocsWithBody = cache(
  (folderId: string, limit = 50): Promise<TableResult<KbDoc>> =>
    readTable<KbDoc>('admin_kb_docs', (db) =>
      db
        .from('admin_kb_docs')
        .select('id, folder_id, title, slug, body_md, created_at, updated_at')
        .eq('folder_id', folderId)
        .order('updated_at', { ascending: false })
        .limit(limit),
    ),
);

export const getKbDoc = cache(
  (id: string): Promise<TableResult<KbDoc>> =>
    readTable<KbDoc>('admin_kb_docs', (db) =>
      db.from('admin_kb_docs').select('id, folder_id, title, slug, body_md, created_at, updated_at').eq('id', id).limit(1),
    ),
);

export const listReminders = cache(
  (includeDone = false): Promise<TableResult<Reminder>> =>
    readTable<Reminder>('admin_reminders', (db) => {
      let q = db
        .from('admin_reminders')
        .select('id, title, due_at, snoozed_until, done_at, link, notes, created_at')
        .order('due_at', { ascending: true })
        .limit(500);
      if (!includeDone) q = q.is('done_at', null);
      return q;
    }),
);

export const listDoneReminders = cache(
  (): Promise<TableResult<Reminder>> =>
    readTable<Reminder>('admin_reminders', (db) =>
      db
        .from('admin_reminders')
        .select('id, title, due_at, snoozed_until, done_at, link, notes, created_at')
        .not('done_at', 'is', null)
        .order('done_at', { ascending: false })
        .limit(30),
    ),
);

export const listExpenses = cache(
  (): Promise<TableResult<Expense>> =>
    readTable<Expense>('admin_expenses', (db) =>
      db.from('admin_expenses').select('id, month, label, amount_usd, created_at').order('month', { ascending: false }).limit(600),
    ),
);

/** `select('*')` so the inbox works before and after the notes column exists. */
export const listMarketingLeads = cache(
  (limit = 500): Promise<TableResult<MarketingLead>> =>
    readTable<MarketingLead>('marketing_leads', (db) =>
      db.from('marketing_leads').select('*').order('created_at', { ascending: false }).limit(limit),
    ),
);

/** Folder id for a fixed section slug (social-media, outbound, …), or null if not created yet. */
export async function folderBySlug(slug: string): Promise<TableResult<KbFolder>> {
  return readTable<KbFolder>('admin_kb_folders', (db) =>
    db.from('admin_kb_folders').select('id, name, slug, position, updated_at').eq('slug', slug).limit(1),
  );
}
