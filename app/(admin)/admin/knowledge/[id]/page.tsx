import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, FileText } from 'lucide-react';
import { KbEditor } from '@/components/admin/kb-client';
import { AdminPage, TableNotice } from '@/components/admin/ui';
import { requireAdminPage } from '@/lib/admin/guard';
import { getKbDoc, listKbFolders } from '@/lib/admin/store';
import { dateTime } from '@/lib/admin/format';

export const metadata = { title: 'Document' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function KbDocPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [doc, folders] = await Promise.all([getKbDoc(id), listKbFolders()]);

  if (!doc.ok || !folders.ok) {
    return (
      <AdminPage title="Document" icon={FileText}>
        <TableNotice message={!doc.ok ? doc.message : !folders.ok ? folders.message : ''} />
      </AdminPage>
    );
  }
  const row = doc.rows[0];
  if (!row) notFound();
  const backHref = row.folder_id ? `/admin/knowledge?folder=${row.folder_id}` : '/admin/knowledge';

  return (
    <AdminPage
      title={row.title}
      icon={FileText}
      description={`/${row.slug} · created ${dateTime(row.created_at)} · last edit ${dateTime(row.updated_at)}`}
      actions={
        <Link href={backHref} className="inline-flex h-8 items-center gap-1.5 rounded-gd-md border border-gd-line px-2.5 text-[12.5px] text-gd-fg-muted hover:bg-gd-hover hover:text-gd-fg">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back
        </Link>
      }
    >
      <KbEditor
        key={row.updated_at}
        doc={{ id: row.id, title: row.title, folder_id: row.folder_id, body_md: row.body_md }}
        folders={folders.rows.map((f) => ({ id: f.id, name: f.name }))}
        backHref={backHref}
      />
    </AdminPage>
  );
}
