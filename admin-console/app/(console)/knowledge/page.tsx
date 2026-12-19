import type { Metadata } from 'next';
import Link from 'next/link';
import { BookOpen, FileText, Folder, Plus } from 'lucide-react';
import { requireSession } from '@/lib/auth/session';
import { requestNow } from '@/lib/now';
import { listKbDocs, listKbFolders } from '@/lib/data/store';
import { relativeTime } from '@/lib/logic/snooze';
import { cn } from '@/lib/cn';
import { ButtonLink, Empty, Notice, PageHeader, Panel } from '@/components/ui';
import { FolderActions, NewFolderForm } from '@/components/kb';

export const metadata: Metadata = { title: 'Knowledge base' };

export default async function KnowledgePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSession();
  const sp = await searchParams;
  const folderParam = typeof sp.folder === 'string' ? sp.folder : null;
  const now = await requestNow();
  const [folders, docs] = await Promise.all([listKbFolders(), listKbDocs(null, 500)]);

  const allDocs = docs.ok ? docs.rows : [];
  const countByFolder = new Map<string, number>();
  for (const d of allDocs) {
    const k = d.folder_id ?? 'unfiled';
    countByFolder.set(k, (countByFolder.get(k) ?? 0) + 1);
  }
  const folderRows = folders.ok ? folders.rows : [];
  const current = folderParam === 'unfiled' ? null : (folderRows.find((f) => f.id === folderParam) ?? null);
  const shown =
    folderParam === 'unfiled' ? allDocs.filter((d) => !d.folder_id) : current ? allDocs.filter((d) => d.folder_id === current.id) : allDocs;
  const heading = folderParam === 'unfiled' ? 'Unfiled' : (current?.name ?? 'All documents');

  const item = (active: boolean) =>
    cn('flex h-8 items-center gap-2 rounded-md px-2.5 text-[13px] transition-colors', active ? 'bg-raised text-fg' : 'text-muted hover:bg-hover hover:text-fg');

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Build"
        title="Knowledge base"
        description="Folders and Markdown docs for how the business runs: pricing facts, SOPs, objections, scripts, vendor notes."
        actions={
          <ButtonLink href={`/knowledge/new${current ? `?folder=${current.id}` : ''}`} variant="primary">
            <Plus className="h-4 w-4" aria-hidden /> New doc
          </ButtonLink>
        }
      />
      {(!folders.ok || !docs.ok) && <Notice>{!folders.ok ? folders.message : !docs.ok ? docs.message : ''}</Notice>}

      <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="space-y-3">
          <nav aria-label="Folders" className="space-y-px">
            <Link href="/knowledge" className={item(!folderParam)}>
              <BookOpen className="h-4 w-4 text-subtle" aria-hidden />
              <span className="flex-1 truncate">All documents</span>
              <span className="font-mono text-[11px] text-subtle">{allDocs.length}</span>
            </Link>
            {folderRows.map((f) => (
              <Link key={f.id} href={`/knowledge?folder=${f.id}`} className={item(current?.id === f.id)}>
                <Folder className="h-4 w-4 text-subtle" aria-hidden />
                <span className="flex-1 truncate">{f.name}</span>
                <span className="font-mono text-[11px] text-subtle">{countByFolder.get(f.id) ?? 0}</span>
              </Link>
            ))}
            {(countByFolder.get('unfiled') ?? 0) > 0 && (
              <Link href="/knowledge?folder=unfiled" className={item(folderParam === 'unfiled')}>
                <Folder className="h-4 w-4 text-subtle" aria-hidden />
                <span className="flex-1 truncate">Unfiled</span>
                <span className="font-mono text-[11px] text-subtle">{countByFolder.get('unfiled')}</span>
              </Link>
            )}
          </nav>
          {folders.ok && <NewFolderForm />}
        </aside>

        <Panel title={heading} description={`${shown.length} document${shown.length === 1 ? '' : 's'}`} actions={current ? <FolderActions id={current.id} name={current.name} /> : undefined} bodyClassName="p-0">
          {shown.length === 0 ? (
            <div className="p-4">
              <Empty title="No documents here yet" icon={<FileText className="h-5 w-5" />}>
                Start with your pricing facts, the onboarding SOP or the top 5 objections and answers.
              </Empty>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {shown.map((d) => (
                <li key={d.id}>
                  <Link href={`/knowledge/${d.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-hover">
                    <FileText className="h-4 w-4 shrink-0 text-subtle" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-[13.5px] text-fg">{d.title}</span>
                    {!current && d.folder_id && (
                      <span className="hidden truncate text-[11.5px] text-subtle sm:inline">{folderRows.find((f) => f.id === d.folder_id)?.name}</span>
                    )}
                    <span className="shrink-0 font-mono text-[11px] text-subtle">{relativeTime(Date.parse(d.updated_at), now)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
