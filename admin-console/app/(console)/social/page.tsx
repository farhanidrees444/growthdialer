import type { Metadata } from 'next';
import { requireSession } from '@/lib/auth/session';
import { SECTION_FOLDERS } from '@/lib/logic/sections';
import { SectionNotes } from '@/components/section-notes';

export const metadata: Metadata = { title: SECTION_FOLDERS['social-media'].name };

export default async function SocialPage() {
  await requireSession();
  return <SectionNotes slug="social-media" eyebrow="Grow" description="Posting plan, content ideas and what worked. Signups by source live on Marketing funnel." />;
}
