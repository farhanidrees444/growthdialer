import type { Metadata } from 'next';
import { ArrowLeft } from 'lucide-react';
import { requireSession } from '@/lib/auth/session';
import { listKbFolders } from '@/lib/data/store';
import { SECTION_FOLDERS, type SectionFolderSlug } from '@/lib/logic/sections';
import { ButtonLink, PageHeader } from '@/components/ui';
import { KbEditor } from '@/components/kb';

export const metadata: Metadata = { title: 'New document' };

const SECTION_PATH: Record<SectionFolderSlug, string> = {
  'social-media': '/social',
  outbound: '/outbound',
  'personal-development': '/growth',
};

export default async function NewDocPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireSession();
  const sp = await searchParams;
  const sectionRaw = typeof sp.section === 'string' ? sp.section : null;
  const section = sectionRaw && Object.hasOwn(SECTION_FOLDERS, sectionRaw) ? (sectionRaw as SectionFolderSlug) : undefined;
  const folders = await listKbFolders();
  const back = section ? SECTION_PATH[section] : '/knowledge';
  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={section ? SECTION_FOLDERS[section].name : 'Knowledge base'}
        title={section ? 'New note' : 'New document'}
        actions={
          <ButtonLink href={back} variant="ghost">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Back
          </ButtonLink>
        }
      />
      <KbEditor
        folders={folders.ok ? folders.rows : []}
        defaultFolderId={typeof sp.folder === 'string' ? sp.folder : null}
        section={section}
        afterSaveHref={section ? back : undefined}
      />
    </div>
  );
}
