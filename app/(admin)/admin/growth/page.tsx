import { Sprout } from 'lucide-react';
import { SectionNotesPage } from '@/components/admin/section-notes';
import { requireAdminPage } from '@/lib/admin/guard';

export const metadata = { title: 'Personal development' };

export default async function GrowthPage() {
  await requireAdminPage();
  return (
    <SectionNotesPage
      section="personal-development"
      title="Personal development"
      icon={Sprout}
      description="Quarterly goals, weekly review and learning notes."
    />
  );
}
