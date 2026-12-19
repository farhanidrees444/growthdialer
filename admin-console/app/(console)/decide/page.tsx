import type { Metadata } from 'next';
import { requireSession } from '@/lib/auth/session';
import { requestNow } from '@/lib/now';
import { loadTeam } from '@/lib/data/agents';
import { decisionQueue } from '@/lib/logic/agents';
import { Notice, PageHeader } from '@/components/ui';
import { DecideDeck } from '@/components/agents/decide-deck';
import { subjectHref } from '@/components/agents/finding-card';

export const metadata: Metadata = { title: 'Decisions' };

export default async function DecidePage() {
  await requireSession();
  const now = await requestNow();
  const data = await loadTeam();
  const queue = decisionQueue(data.findings, now).slice(0, 200);
  const cards = queue.map((f) => ({
    id: f.id,
    agent: f.agent,
    kind: f.kind,
    category: f.category,
    title: f.title,
    details_md: f.details_md,
    draft_md: f.draft_md,
    proposal: f.proposal,
    evidence: f.evidence,
    confidence: f.confidence,
    needs_you: f.needs_you,
    subject_ref: f.subject_ref,
    subjectHref: subjectHref(f),
  }));
  return (
    <div className="space-y-4">
      <PageHeader eyebrow="AI Team" title="Decision cards" description="One suggestion at a time, most important first. Use the arrow keys or swipe." />
      {data.notice && <Notice tone="warn">{data.notice}</Notice>}
      <DecideDeck cards={cards} preview={!data.stored} />
    </div>
  );
}
