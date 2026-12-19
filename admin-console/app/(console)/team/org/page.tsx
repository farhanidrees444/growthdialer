import type { Metadata } from 'next';
import Link from 'next/link';
import { requireSession } from '@/lib/auth/session';
import { requestNow } from '@/lib/now';
import { loadTeam } from '@/lib/data/agents';
import { AGENTS, isWaiting } from '@/lib/logic/agents';
import { HEAD_ORDER, STAGE_LABEL, TRIGGER_LABEL, subAgentsOf, type SubAgent } from '@/lib/logic/org';
import { Badge, PageHeader, type Tone } from '@/components/ui';
import { AgentAvatar } from '@/components/agents/bits';

export const metadata: Metadata = { title: 'Org chart · AI Team' };

const STAGE_TONE: Record<SubAgent['stage'], Tone> = { live: 'ok', next: 'accent', planned: 'neutral' };

function SubAgentCard({ s, waiting }: { s: SubAgent; waiting: number }) {
  return (
    <div className="rounded-md border border-line bg-panel p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-semibold text-fg">{s.name}</p>
        <div className="flex shrink-0 gap-1">
          {waiting > 0 && <Badge tone="bad">{waiting} waiting</Badge>}
          <Badge tone={STAGE_TONE[s.stage]}>{STAGE_LABEL[s.stage]}</Badge>
        </div>
      </div>
      <p className="mt-1 text-[12px] text-muted">{s.job}</p>
      <p className="mt-2 text-[11.5px] text-subtle">
        {TRIGGER_LABEL[s.trigger]}
        {s.events?.length ? `: ${s.events.join(', ')}` : ''}
      </p>
      <p className="mt-1 text-[11.5px] text-subtle">
        <span className="font-medium text-muted">Alone: </span>
        {s.mayDoAlone.length ? s.mayDoAlone.join('; ') : 'nothing, drafts only'}
      </p>
      {s.needsYou.length > 0 && (
        <p className="mt-0.5 text-[11.5px] text-subtle">
          <span className="font-medium text-muted">Needs you: </span>
          {s.needsYou.join('; ')}
        </p>
      )}
    </div>
  );
}

export default async function OrgChartPage() {
  await requireSession();
  const now = await requestNow();
  const data = await loadTeam();
  const waitingByKind = new Map<string, number>();
  for (const f of data.findings) if (isWaiting(f, now)) waitingByKind.set(f.kind, (waitingByKind.get(f.kind) ?? 0) + 1);
  const waitingFor = (s: SubAgent) => s.kinds.reduce((n, k) => n + (waitingByKind.get(k) ?? 0), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="AI Team"
        title="Org chart"
        description="You decide. Mark brings you only what needs you; each head runs sub-agents with written limits. Anything with money, prices, refunds or a first message to a customer waits for your Approve."
      />

      <div className="flex flex-col items-center gap-2">
        <div className="rounded-lg border border-fg bg-fg px-5 py-2 text-center text-white">
          <p className="text-[13px] font-semibold">You · Founder</p>
          <p className="text-[11.5px] opacity-80">Approvals and big decisions</p>
        </div>
        <div className="h-4 w-px bg-line" />
        <Link href="/team/mark" className="flex items-center gap-3 rounded-lg border border-line bg-panel px-4 py-2 shadow-panel hover:border-accent-line">
          <AgentAvatar agent="mark" size={32} />
          <div>
            <p className="text-[13px] font-semibold text-fg">Mark · {AGENTS.mark.role}</p>
            <p className="text-[11.5px] text-subtle">{subAgentsOf('mark').map((s) => s.name).join(', ')}</p>
          </div>
        </Link>
        <div className="h-4 w-px bg-line" />
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {HEAD_ORDER.map((h) => {
          const a = AGENTS[h];
          const subs = subAgentsOf(h);
          return (
            <section key={h} className="space-y-2 rounded-lg border border-line bg-canvas p-3">
              <Link href={`/team/${h}`} className="flex items-center gap-2.5 hover:text-accent-text">
                <AgentAvatar agent={h} size={30} />
                <div>
                  <p className="text-[13.5px] font-semibold text-fg">{a.name}</p>
                  <p className="text-[11.5px] text-subtle">{a.role}</p>
                </div>
              </Link>
              {subs.map((s) => (
                <SubAgentCard key={s.id} s={s} waiting={waitingFor(s)} />
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}
