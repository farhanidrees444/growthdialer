import Link from 'next/link';
import { ArrowLeft, FilePlus } from 'lucide-react';
import { KbEditor } from '@/components/admin/kb-client';
import { AdminPage, TableNotice } from '@/components/admin/ui';
import { requireAdminPage } from '@/lib/admin/guard';
import { listKbFolders } from '@/lib/admin/store';

export const metadata = { title: 'New document' };

export default async function NewKbDocPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminPage();
  const raw = (await searchParams).folder;
  const folderParam = Array.isArray(raw) ? raw[0] : raw;
  const folders = await listKbFolders();

  return (
    <AdminPage
      title="New document"
      icon={FilePlus}
      actions={
        <Link href="/admin/knowledge" className="inline-flex h-8 items-center gap-1.5 rounded-gd-md border border-gd-line px-2.5 text-[12.5px] text-gd-fg-muted hover:bg-gd-hover hover:text-gd-fg">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Knowledge base
        </Link>
      }
    >
      {!folders.ok ? (
        <TableNotice message={folders.message} />
      ) : (
        <KbEditor
          folders={folders.rows.map((f) => ({ id: f.id, name: f.name }))}
          defaultFolderId={folders.rows.some((f) => f.id === folderParam) ? folderParam : null}
        />
      )}
    </AdminPage>
  );
}
