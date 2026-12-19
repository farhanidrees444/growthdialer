import Link from 'next/link';
import { AGENTS, CATEGORY_LABEL, isWaiting, type FindingRow, type FindingStatus } from '@/lib/logic/agents';
import { relativeTime } from '@/lib/logic/snooze';
import { cn } from '@/lib/cn';
import { Badge, type Tone } from '@/components/ui';
import { Markdown } from '@/components/markdown';
import { AgentAvatar, Confidence } from '@/components/agents/bits';
import { DecisionButtons } from '@/components/agents/decision-buttons';
import { CopyButton } from '@/components/agents/copy-button';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const STATUS_TONE: Record<FindingStatus, Tone> = { new: 'accent', approved: 'ok', rejected: 'neutral', snoozed: 'warn', done: 'neutral' };
export const STATUS_LABEL: Record<FindingStatus, string> = { new: 'Waiting', approved: 'Approved', rejected: 'Rejected', snoozed: 'Snoozed', done: 'Done' };

/** Where "View user" goes for a finding's subject. */
export function subjectHref(f: Pick<FindingRow, 'subject_ref' | 'kind'>): string | null {
  const ref = f.subject_ref;
  if (!ref) return null;
  if (ref.startsWith('/')) return ref;
  if (f.kind === 'lead_waiting') return '/acquisition#leads';
  if (UUID.test(ref)) return `/customers/${ref}`;
  return null;
}

/** One suggestion: what was found, why, the proposal and draft, and the decision buttons. */
export function FindingCard({ f, now, preview, showAgent = true, threadHref }: { f: FindingRow; now: number; preview: boolean; showAgent?: boolean; threadHref?: string }) {
  const a = AGENTS[f.agent];
  const subject = subjectHref(f);
  const waiting = isWaiting(f, now);
  const status: FindingStatus = f.status === 'snoozed' && waiting ? 'new' : f.status;
  return (
    <article className={cn('rounded-lg border bg-panel shadow-panel', f.needs_you && waiting ? 'border-accent-line' : 'border-line')}>
      <header className="flex flex-wrap items-center gap-2 border-b border-line px-3.5 py-2 text-[11.5px] text-subtle">
        {showAgent && (
          <span className="inline-flex items-center gap-1.5 font-medium text-fg">
            <AgentAvatar agent={f.agent} size={18} /> {a.name}
          </span>
        )}
        <Badge>{CATEGORY_LABEL[f.category]}</Badge>
        <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>
        {f.needs_you && waiting && <Badge tone="bad">Waiting for you</Badge>}
        {f.status === 'snoozed' && !waiting && f.snoozed_until && <span>until {relativeTime(Date.parse(f.snoozed_until), now).replace(/^in /, '')}</span>}
        <span className="ml-auto inline-flex items-center gap-3">
          <Confidence value={f.confidence} />
          <span title={f.updated_at}>{relativeTime(Date.parse(f.updated_at), now)}</span>
        </span>
      </header>
      <div className="space-y-2.5 px-3.5 py-3">
        <h3 className="text-[13.5px] font-semibold leading-snug text-fg">
          {threadHref ? (
            <Link href={threadHref} className="hover:text-accent-text hover:underline">
              {f.title}
            </Link>
          ) : (
            f.title
          )}
        </h3>
        {f.proposal && (
          <p className="text-[12.5px] text-muted">
            <span className="font-semibold text-fg">Proposal: </span>
            {f.proposal}
          </p>
        )}
        {f.details_md && <Markdown source={f.details_md} className="prose-console !text-[12.5px] text-muted" />}
        {f.draft_md && (
          <div className="rounded-md border border-line bg-raised">
            <div className="flex items-center justify-between border-b border-line px-3 py-1">
              <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-subtle">
                Draft {f.draft_by === 'llm' ? '(AI-polished)' : ''} · will draft only, nothing is sent
              </span>
              <CopyButton text={f.draft_md} />
            </div>
            <pre className="whitespace-pre-wrap px-3 py-2 font-sans text-[12.5px] leading-relaxed text-fg">{f.draft_md}</pre>
          </div>
        )}
        {f.evidence && Object.keys(f.evidence).length > 0 && (
          <details className="text-[12px]">
            <summary className="cursor-pointer select-none text-subtle hover:text-fg">Evidence</summary>
            <pre className="mt-1.5 max-h-56 overflow-auto rounded-md border border-line bg-raised p-2 font-mono text-[11px] text-muted">{JSON.stringify(f.evidence, null, 2)}</pre>
          </details>
        )}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3.5 py-2">
        <DecisionButtons id={f.id} status={status} preview={preview} />
        <span className="flex items-center gap-3 text-[12px]">
          {subject && (
            <Link href={subject} className="font-medium text-accent-text hover:underline">
              View user
            </Link>
          )}
          {threadHref && (
            <Link href={threadHref} className="font-medium text-accent-text hover:underline">
              Thread →
            </Link>
          )}
        </span>
      </footer>
    </article>
  );
}
