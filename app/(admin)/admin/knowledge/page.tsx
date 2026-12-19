import Link from 'next/link';
import { BookOpen, FileText, Folder, Plus } from 'lucide-react';
import { SectionCard } from '@/components/ui/section-card';
import { FolderActions, NewFolderForm } from '@/components/admin/kb-client';
import { AdminPage, EmptyState, TableNotice } from '@/components/admin/ui';
import { requestNow, requireAdminPage } from '@/lib/admin/guard';
import { listKbDocs, listKbFolders } from '@/lib/admin/store';
import { relativeTime } from '@/lib/admin/snooze';
import { cn } from '@/lib/utils';

export const metadata = { title: 'Knowledge base' };

const SUGGESTED = ['Feature → benefit map', 'FAQs', 'How-tos', 'Pricing facts', 'Objection handling', 'Competitor notes'];

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function KnowledgePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminPage();
  const folderParam = first((await searchParams).folder) ?? null;
  const now = await requestNow();
  const [folders, docs] = await Promise.all([listKbFolders(), listKbDocs(null, 500)]);

  const newDocButton = (
    <Link
      href={folderParam && folderParam !== 'unfiled' ? `/admin/knowledge/new?folder=${folderParam}` : '/admin/knowledge/new'}
      className="inline-flex h-8 items-center gap-1.5 rounded-gd-md bg-gd-accent px-3 text-[13px] font-medium text-gd-accent-fg outline-none transition-colors hover:bg-gd-accent-hover focus-visible:shadow-[var(--gd-ring)]"
    >
      <Plus className="h-4 w-4" aria-hidden /> New document
    </Link>
  );

  if (!folders.ok || !docs.ok) {
    return (
      <AdminPage title="Knowledge base" icon={BookOpen} description="The single source of truth for site copy, sales and AI agents.">
        <TableNotice message={(!folders.ok ? folders.message : !docs.ok ? docs.message : '') || 'Unavailable.'} />
      </AdminPage>
    );
  }

  const countBy = new Map<string, number>();
  for (const d of docs.rows) countBy.set(d.folder_id ?? 'unfiled', (countBy.get(d.folder_id ?? 'unfiled') ?? 0) + 1);
  const activeFolder = folderParam ? folders.rows.find((f) => f.id === folderParam) ?? null : null;
  const shown = folderParam === 'unfiled' ? docs.rows.filter((d) => !d.folder_id) : activeFolder ? docs.rows.filter((d) => d.folder_id === activeFolder.id) : docs.rows;
  const folderName = new Map(folders.rows.map((f) => [f.id, f.name]));

  const navItem = (href: string, label: string, count: number, active: boolean) => (
    <Link
      key={href}
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex items-center justify-between gap-2 rounded-gd-md px-2.5 py-1.5 text-[13px] outline-none transition-colors focus-visible:shadow-[var(--gd-ring)]',
        active ? 'bg-gd-raised text-gd-fg' : 'text-gd-fg-muted hover:bg-gd-hover hover:text-gd-fg',
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        <Folder className="h-3.5 w-3.5 shrink-0 text-gd-fg-subtle" aria-hidden />
        <span className="truncate">{label}</span>
      </span>
      <span className="text-[11.5px] tabular-nums text-gd-fg-subtle">{count}</span>
    </Link>
  );

  return (
    <AdminPage
      title="Knowledge base"
      icon={BookOpen}
      description="Feature → benefit map, FAQs, how-tos and pricing facts in one place: the single source of truth for site copy, sales and AI agents."
      actions={newDocButton}
      wide
    >
      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <SectionCard title="Folders" icon={Folder} bodyClassName="space-y-0.5 p-2">
          {navItem('/admin/knowledge', 'All documents', docs.rows.length, !folderParam)}
          {folders.rows.map((f) => navItem(`/admin/knowledge?folder=${f.id}`, f.name, countBy.get(f.id) ?? 0, activeFolder?.id === f.id))}
          {(countBy.get('unfiled') ?? 0) > 0 && navItem('/admin/knowledge?folder=unfiled', 'Unfiled', countBy.get('unfiled') ?? 0, folderParam === 'unfiled')}
          <div className="border-t border-gd-line px-0.5 pt-2.5 mt-2">
            <NewFolderForm />
          </div>
        </SectionCard>

        <SectionCard
          title={activeFolder ? activeFolder.name : folderParam === 'unfiled' ? 'Unfiled' : 'All documents'}
          icon={FileText}
          description={`${shown.length} document${shown.length === 1 ? '' : 's'}, newest edits first.`}
          actions={activeFolder ? <FolderActions id={activeFolder.id} name={activeFolder.name} /> : undefined}
          flush
        >
          {shown.length === 0 ? (
            <div className="p-4">
              <EmptyState
                icon={BookOpen}
                title={docs.rows.length === 0 ? 'Start the knowledge base' : 'No documents here yet'}
                action={newDocButton}
              >
                {docs.rows.length === 0 ? (
                  <>Suggested folders: {SUGGESTED.join(' · ')}. Write facts once here and reuse them for the website, sales replies and AI agents.</>
                ) : (
                  'Create a document in this folder.'
                )}
              </EmptyState>
            </div>
          ) : (
            <ul className="divide-y divide-gd-line">
              {shown.map((d) => (
                <li key={d.id}>
                  <Link
                    href={`/admin/knowledge/${d.id}`}
                    className="flex items-center gap-3 px-4 py-3 outline-none transition-colors hover:bg-gd-hover focus-visible:shadow-[inset_var(--gd-ring)]"
                  >
                    <FileText className="h-4 w-4 shrink-0 text-gd-fg-subtle" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-medium text-gd-fg">{d.title}</p>
                      <p className="truncate text-[12px] text-gd-fg-subtle">
                        {d.folder_id ? folderName.get(d.folder_id) ?? 'Folder' : 'Unfiled'} · /{d.slug}
                      </p>
                    </div>
                    <span className="shrink-0 text-[12px] text-gd-fg-subtle">edited {relativeTime(Date.parse(d.updated_at), now)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>
    </AdminPage>
  );
}
