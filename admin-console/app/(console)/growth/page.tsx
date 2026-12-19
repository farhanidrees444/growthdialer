import type { Metadata } from 'next';
import { requireSession } from '@/lib/auth/session';
import { SECTION_FOLDERS } from '@/lib/logic/sections';
import { SectionNotes } from '@/components/section-notes';

export const metadata: Metadata = { title: SECTION_FOLDERS['personal-development'].name };

export default async function GrowthPage() {
  await requireSession();
  return <SectionNotes slug="personal-development" eyebrow="Founder" description="Goals, habits and the weekly review." />;
}
