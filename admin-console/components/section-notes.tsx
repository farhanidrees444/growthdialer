import Link from 'next/link';
import { Pencil, Plus } from 'lucide-react';
import { folderBySlug, listKbDocsWithBody } from '@/lib/data/store';
import { SECTION_FOLDERS, type SectionFolderSlug } from '@/lib/logic/sections';
import { dateTime } from '@/lib/logic/format';
import { ButtonLink, Empty, Notice, PageHeader, Panel } from '@/components/ui';
import { Markdown } from '@/components/markdown';
import { StartChecklistButton } from '@/components/kb';

/**
 * Notes sections (Social media, Outbound, Personal development): Markdown
 * docs kept in a fixed knowledge-base folder, created on first save.
 */
export async function SectionNotes({
  slug,
  eyebrow,
  description,
  children,
}: {
  slug: SectionFolderSlug;
  eyebrow: string;
  description: string;
  children?: React.ReactNode;
}) {
  const def = SECTION_FOLDERS[slug];
  const folder = await folderBySlug(slug);
  const folderId = folder.ok ? (folder.rows[0]?.id ?? null) : null;
  const docs = folderId ? await listKbDocsWithBody(folderId, 50) : null;
  const rows = docs && docs.ok ? docs.rows : [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={eyebrow}
        title={def.name}
        description={description}
        actions={
          <ButtonLink href={`/knowledge/new?section=${slug}`} variant="primary">
            <Plus className="h-4 w-4" aria-hidden /> New note
          </ButtonLink>
        }
      />
      {children}
      {!folder.ok ? (
        <Notice>{folder.message}</Notice>
      ) : docs && !docs.ok ? (
        <Notice>{docs.message}</Notice>
      ) : rows.length === 0 ? (
        <Empty title={`No ${def.name.toLowerCase()} notes yet`}>
          <div className="mt-3 flex justify-center">
            <StartChecklistButton section={slug} title={def.starter.title} body={def.starter.body} />
          </div>
        </Empty>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {rows.map((d) => (
            <Panel
              key={d.id}
              title={d.title}
              description={`Updated ${dateTime(d.updated_at)}`}
              actions={
                <Link href={`/knowledge/${d.id}`} className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-muted hover:bg-hover hover:text-fg">
                  <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
                </Link>
              }
            >
              {d.body_md.trim() ? <Markdown source={d.body_md} /> : <p className="text-[13px] text-subtle">Empty note.</p>}
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
