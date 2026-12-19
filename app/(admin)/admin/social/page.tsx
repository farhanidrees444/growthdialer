import { Share2 } from 'lucide-react';
import { SectionNotesPage } from '@/components/admin/section-notes';
import { requireAdminPage } from '@/lib/admin/guard';

export const metadata = { title: 'Social media' };

export default async function SocialPage() {
  await requireAdminPage();
  return (
    <SectionNotesPage
      section="social-media"
      title="Social media"
      icon={Share2}
      description="Posting checklist and notes. Account stats need each network connected; until then this is your playbook."
    />
  );
}
