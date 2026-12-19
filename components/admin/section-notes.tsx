import { requestNow } from '@/lib/admin/guard';
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { ArrowUpRight, ListChecks, NotebookPen } from 'lucide-react';
import { SectionCard } from '@/components/ui/section-card';
import { Markdown } from '@/components/admin/markdown';
import { SectionNoteButton } from '@/components/admin/kb-client';
import { AdminPage, EmptyState, TableNotice } from '@/components/admin/ui';
import { folderBySlug, listKbDocsWithBody } from '@/lib/admin/store';
import { SECTION_FOLDERS, type SectionFolderSlug } from '@/lib/admin/sections';
import { relativeTime } from '@/lib/admin/snooze';

/**
 * A minimal section (Social media, Outbound, Personal development): its
 * checklists and notes are knowledge-base docs in a fixed folder.
 */
export async function SectionNotesPage({
  section,
  title,
  description,
  icon,
}: {
  section: SectionFolderSlug;
  title: string;
  description: string;
  icon: LucideIcon;
}) {
  const def = SECTION_FOLDERS[section];
  const now = await requestNow();
  const folder = await folderBySlug(section);
  const folderRow = folder.ok ? folder.rows[0] ?? null : null;
  const docs = folderRow ? await listKbDocsWithBody(folderRow.id, 20) : null;

  const newNote = (
    <SectionNoteButton section={section} title={`${def.name} note`} body="" label="New note" />
  );

  return (
    <AdminPage title={title} icon={icon} description={description} actions={folder.ok ? newNote : undefined}>
      {!folder.ok ? (
        <TableNotice message={folder.message} />
      ) : docs && !docs.ok ? (
        <TableNotice message={docs.message} />
      ) : !docs || docs.rows.length === 0 ? (
        <SectionCard title="Get started" icon={ListChecks}>
          <EmptyState
            icon={ListChecks}
            title="No checklist yet"
            action={<SectionNoteButton section={section} title={def.starter.title} body={def.starter.body} label="Start with this checklist" primary />}
          >
            A suggested starting checklist is below. It is saved to the knowledge base (folder “{def.name}”) only when you click start, and you
            can edit it there.
          </EmptyState>
          <div className="mt-4 rounded-gd-md border border-gd-line bg-gd-sunken/40 p-4">
            <p className="mb-2 text-[13.5px] font-semibold text-gd-fg">{def.starter.title}</p>
            <Markdown source={def.starter.body} />
          </div>
        </SectionCard>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {docs.rows.map((d) => (
            <SectionCard
              key={d.id}
              title={d.title}
              icon={NotebookPen}
              description={`edited ${relativeTime(Date.parse(d.updated_at), now)}`}
              actions={
                <Link href={`/admin/knowledge/${d.id}`} className="inline-flex items-center gap-1 text-[12.5px] text-gd-fg-muted hover:text-gd-fg">
                  Edit <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              }
            >
              {d.body_md.trim() ? <Markdown source={d.body_md} /> : <p className="text-[13px] text-gd-fg-subtle">Empty note.</p>}
            </SectionCard>
          ))}
        </div>
      )}
    </AdminPage>
  );
}
