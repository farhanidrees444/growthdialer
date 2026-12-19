import { Send } from 'lucide-react';
import { SectionNotesPage } from '@/components/admin/section-notes';
import { requireAdminPage } from '@/lib/admin/guard';

export const metadata = { title: 'Outbound' };

export default async function OutboundPage() {
  await requireAdminPage();
  return (
    <SectionNotesPage
      section="outbound"
      title="Outbound"
      icon={Send}
      description="ICP, daily outbound routine and sequence notes. Sending stats need the outreach tool connected."
    />
  );
}
