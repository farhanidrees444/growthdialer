import type { Metadata } from 'next';
import Link from 'next/link';
import { requireSession } from '@/lib/auth/session';
import { requestNow } from '@/lib/now';
import { loadTeam } from '@/lib/data/agents';
import { llmConfig } from '@/lib/data/agent-llm';
import { AGENTS, RUN_ORDER, decisionQueue, isOpen, isWaiting, runGrid, schedulerOnline } from '@/lib/logic/agents';
import { relativeTime } from '@/lib/logic/snooze';
import { Badge, ButtonLink, Notice, PageHeader } from '@/components/ui';
import { AgentAvatar, RunGrid } from '@/components/agents/bits';
import { RunNowButton } from '@/components/agents/run-now';

export const metadata: Metadata = { title: 'AI Team' };

export default async function TeamPage() {
  await requireSession();
  const now = await requestNow();
  const data = await loadTeam();
  const queue = decisionQueue(data.findings, now);
  const llm = llmConfig();
  const online = schedulerOnline(data.runs, now);

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="AI Team"
        title="Your agents"
        description="The agents read the product every 5 minutes (the site check every hour) and leave suggestions. Nothing is sent or changed until you approve, and approving only records your decision: messages are drafts you send yourself."
        actions={
          <>
            <ButtonLink href="/team/org" className="!h-7 !px-2.5 !text-[12px]">
              Org chart
            </ButtonLink>
            <ButtonLink href="/decide" variant="primary" className="!h-7 !px-2.5 !text-[12px]">
              Decide ({queue.length})
            </ButtonLink>
            <RunNowButton label="Run all now" />
          </>
        }
      />
      {data.notice && <Notice tone="warn">{data.notice}</Notice>}
      <div className="flex flex-wrap gap-2 text-[12px] text-muted">
        <Badge tone={data.runs.length === 0 ? 'neutral' : online ? 'ok' : 'bad'}>
          Scheduler {data.runs.length === 0 ? 'no runs yet' : online ? 'online' : 'offline (no good run in 26 h)'}
        </Badge>
        <Badge tone="neutral">Every 5 minutes · site check hourly</Badge>
        <Badge tone={llm.enabled ? 'accent' : 'neutral'}>{llm.enabled ? `AI drafts on (${llm.provider})` : 'Rules only (no AI model)'}</Badge>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {(['mark', ...RUN_ORDER.filter((a) => a !== 'mark')] as const).map((id) => {
          const a = AGENTS[id];
          const mine = data.findings.filter((f) => f.agent === id);
          const waiting = mine.filter((f) => isWaiting(f, now)).length;
          const open = mine.filter((f) => isOpen(f, now)).length;
          const runs = data.runs.filter((r) => r.agent === id);
          const last = runs[0];
          const all = id === 'mark' ? data.findings.filter((f) => isWaiting(f, now)).length : waiting;
          return (
            <Link key={id} href={`/team/${id}`} className="group block rounded-lg border border-line bg-panel p-4 shadow-panel transition-colors hover:border-accent-line">
              <div className="flex items-start gap-3">
                <AgentAvatar agent={id} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-fg group-hover:text-accent-text">{a.name}</p>
                  <p className="text-[12px] text-subtle">{a.role}</p>
                </div>
                {all > 0 && <Badge tone="bad">{all} waiting</Badge>}
              </div>
              <p className="mt-2.5 text-[12.5px] text-muted">{a.tagline}</p>
              <div className="mt-3 flex items-center justify-between gap-2">
                <RunGrid cells={runGrid(runs, 14, now)} size={11} />
                <span className="text-[11.5px] text-subtle">
                  {last ? `${last.status === 'ok' ? 'ran' : last.status} ${relativeTime(Date.parse(last.started_at), now)}` : 'never ran'}
                </span>
              </div>
              <p className="mt-2 text-[11.5px] text-subtle">
                {id === 'mark' ? `${data.findings.filter((f) => isOpen(f, now)).length} open across the team` : `${open} open`}
              </p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
