import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { requireSession } from '@/lib/auth/session';
import { getKbDoc, listKbFolders } from '@/lib/data/store';
import { dateTime } from '@/lib/logic/format';
import { ButtonLink, Notice, PageHeader } from '@/components/ui';
import { DeleteDocButton, KbEditor } from '@/components/kb';

export const metadata: Metadata = { title: 'Document' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function DocPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [doc, folders] = await Promise.all([getKbDoc(id), listKbFolders()]);
  if (!doc.ok) return <Notice>{doc.message}</Notice>;
  const row = doc.rows[0];
  if (!row) notFound();
  const folderRows = folders.ok ? folders.rows : [];
  const folder = folderRows.find((f) => f.id === row.folder_id);
  const back = folder ? `/knowledge?folder=${folder.id}` : '/knowledge';
  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={folder?.name ?? 'Unfiled'}
        title={row.title}
        description={`Updated ${dateTime(row.updated_at)} · created ${dateTime(row.created_at)}`}
        actions={
          <>
            <DeleteDocButton id={row.id} title={row.title} backHref={back} />
            <ButtonLink href={back} variant="ghost">
              <ArrowLeft className="h-4 w-4" aria-hidden /> Back
            </ButtonLink>
          </>
        }
      />
      <KbEditor key={row.updated_at} doc={row} folders={folderRows} />
    </div>
  );
}
