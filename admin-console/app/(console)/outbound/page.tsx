import type { Metadata } from 'next';
import { requireSession } from '@/lib/auth/session';
import { SECTION_FOLDERS } from '@/lib/logic/sections';
import { SectionNotes } from '@/components/section-notes';

export const metadata: Metadata = { title: SECTION_FOLDERS['outbound'].name };

export default async function OutboundPage() {
  await requireSession();
  return <SectionNotes slug="outbound" eyebrow="Grow" description="ICP, scripts, sequences and the daily outbound routine." />;
}
