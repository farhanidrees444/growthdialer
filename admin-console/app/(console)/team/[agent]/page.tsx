import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireSession } from '@/lib/auth/session';
import { requestNow } from '@/lib/now';
import { getAgentSnapshot, listMessages, loadTeam, type RunRow, type TeamData } from '@/lib/data/agents';
import {
  AGENTS,
  INBOX_TABS,
  INBOX_TAB_LABEL,
  inboxCounts,
  inInboxTab,
  isAgentId,
  isInboxTab,
  isOpen,
  isWaiting,
  runGrid,
  type AgentId,
  type FindingRow,
  type InboxTab,
} from '@/lib/logic/agents';
import { PIPELINE_STAGES, STAGE_LABEL, pipelineCounts } from '@/lib/logic/agent-rules';
import { relativeTime } from '@/lib/logic/snooze';
import { num } from '@/lib/logic/format';
import { cn } from '@/lib/cn';
import { Badge, Empty, Notice, Panel, Table, td, th, tr } from '@/components/ui';
import { AgentAvatar, Confidence, RunGrid } from '@/components/agents/bits';
import { RunNowButton } from '@/components/agents/run-now';
import { FindingCard, STATUS_LABEL, STATUS_TONE } from '@/components/agents/finding-card';
import { ReplyForm } from '@/components/agents/reply-form';

type Params = Promise<{ agent: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { agent } = await params;
  return { title: isAgentId(agent) ? `${AGENTS[agent].name} · AI Team` : 'AI Team' };
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function AgentPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  await requireSession();
  const { agent } = await params;
  if (!isAgentId(agent)) notFound();
  const sp = await searchParams;
  const now = await requestNow();
  // Mark's inbox shows every agent's findings; the others only their own.
  const data = await loadTeam(agent === 'mark' ? undefined : agent);
  const ownRuns = data.runs.filter((r) => r.agent === agent);

  return (
    <div className="space-y-4">
      <AgentHeader agent={agent} runs={ownRuns} now={now} data={data} />
      {data.notice && <Notice tone="warn">{data.notice}</Notice>}
      {agent === 'mark' ? (
        <MarkInbox data={data} now={now} tab={isInboxTab(first(sp.tab)) ? (first(sp.tab) as InboxTab) : 'everything'} selected={first(sp.f) ?? null} />
      ) : (
        <AgentBody agent={agent} data={data} now={now} />
      )}
    </div>
  );
}

function AgentHeader({ agent, runs, now, data }: { agent: AgentId; runs: RunRow[]; now: number; data: TeamData }) {
  const a = AGENTS[agent];
  const last = runs[0];
  return (
    <section className="grid gap-3 lg:grid-cols-[1fr_340px]">
      <div className="rounded-lg border border-line bg-panel p-4 shadow-panel">
        <div className="flex items-start gap-3">
          <AgentAvatar agent={agent} size={48} />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-subtle">
              <Link href="/team" className="hover:text-fg">
                AI Team
              </Link>{' '}
              / {a.role}
            </p>
            <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.015em]">{a.name}</h1>
            <p className="mt-1 max-w-3xl text-[13px] text-muted">{a.description}</p>
          </div>
        </div>
        <div className="mt-3 border-t border-line pt-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle">What he owns</p>
          <ul className="mt-1.5 grid gap-x-6 gap-y-1 text-[12.5px] text-fg sm:grid-cols-2">
            {a.owns.map((o) => (
              <li key={o} className="flex gap-2">
                <span aria-hidden className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-accent" />
                {o}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="rounded-lg border border-line bg-panel p-4 shadow-panel">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle">Schedule</p>
          <RunNowButton agent={agent === 'mark' ? undefined : agent} label={agent === 'mark' ? 'Run team now' : 'Run now'} primary />
        </div>
        <p className="mt-1 text-[13px] font-medium">{a.schedule} · 01:17 UTC</p>
        <p className="text-[11.5px] text-subtle">
          {last ? `Last run ${relativeTime(Date.parse(last.started_at), now)} · ${last.status}${last.status === 'ok' ? ` · ${last.findings_count} found` : ''}` : data.stored ? 'No runs yet' : 'Runs are stored after the migration'}
        </p>
        <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle">Last 14 days</p>
        <div className="mt-1.5">
          <RunGrid cells={runGrid(runs, 14, now)} size={15} />
        </div>
        {last?.status === 'error' && last.error && <p className="mt-2 line-clamp-2 text-[11.5px] text-bad">{last.error}</p>}
        <p className="mt-3 text-[11.5px] text-subtle">Read-only on the product. Approving only records your decision.</p>
      </div>
    </section>
  );
}

function AgentBody({ agent, data, now }: { agent: AgentId; data: TeamData; now: number }) {
  const waiting = data.findings.filter((f) => isWaiting(f, now)).sort((a, b) => Number(b.needs_you) - Number(a.needs_you) || b.confidence - a.confidence);
  const approved = data.findings.filter((f) => f.status === 'approved');
  const snoozed = data.findings.filter((f) => f.status === 'snoozed' && !isWaiting(f, now));
  const closed = data.findings.filter((f) => !isOpen(f, now) && f.status !== 'snoozed').slice(0, 30);
  return (
    <>
      {agent === 'jake' && <JakePipeline now={now} />}
      <section className="space-y-2.5">
        <h2 className="flex items-center gap-2 text-[14px] font-semibold">
          Suggestions waiting for you <Badge tone={waiting.length ? 'bad' : 'ok'}>{waiting.length}</Badge>
        </h2>
        {waiting.length === 0 ? (
          <Empty title="Nothing waiting">{AGENTS[agent].name} found nothing that needs you on the last run.</Empty>
        ) : (
          <div className="grid items-start gap-3 xl:grid-cols-2">
            {waiting.map((f) => (
              <FindingCard key={f.id} f={f} now={now} preview={!data.stored} showAgent={false} threadHref={data.stored ? `/team/mark?f=${f.id}` : undefined} />
            ))}
          </div>
        )}
      </section>
      {(approved.length > 0 || snoozed.length > 0) && (
        <Panel title={`Approved and snoozed (${approved.length + snoozed.length})`} description="Approved items stay here until you mark them done." bodyClassName="p-4">
          <FindingTable rows={[...approved, ...snoozed]} now={now} />
        </Panel>
      )}
      {closed.length > 0 && (
        <Panel title="Closed in the last 14 days" bodyClassName="p-4">
          <FindingTable rows={closed} now={now} />
        </Panel>
      )}
    </>
  );
}

function FindingTable({ rows, now }: { rows: FindingRow[]; now: number }) {
  return (
    <Table>
      <thead>
        <tr>
          <th className={th}>Item</th>
          <th className={th}>Status</th>
          <th className={th}>Confidence</th>
          <th className={th}>Updated</th>
          <th className={th} />
        </tr>
      </thead>
      <tbody>
        {rows.map((f) => (
          <tr key={f.id} className={tr}>
            <td className={cn(td, 'max-w-[36rem]')}>
              <span className="line-clamp-1">{f.title}</span>
            </td>
            <td className={td}>
              <Badge tone={STATUS_TONE[f.status]}>{STATUS_LABEL[f.status]}</Badge>
            </td>
            <td className={td}>
              <Confidence value={f.confidence} />
            </td>
            <td className={cn(td, 'whitespace-nowrap text-subtle')}>{relativeTime(Date.parse(f.updated_at), now)}</td>
            <td className={td}>
              <Link href={`/team/mark?f=${f.id}`} className="text-[12px] font-medium text-accent-text hover:underline">
                Open
              </Link>
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

async function JakePipeline({ now }: { now: number }) {
  const snap = await getAgentSnapshot();
  if (!snap.accounts) return <Notice tone="warn">Accounts could not be read, so the pipeline is unavailable.</Notice>;
  const c = pipelineCounts(snap.accounts, now);
  return (
    <section aria-label="Trial pipeline" className="overflow-hidden rounded-lg border border-line bg-panel shadow-panel">
      <div className="border-b border-line px-4 py-2">
        <h2 className="text-[13px] font-semibold">Pipeline · signups of the last 30 days and open trials</h2>
      </div>
      <ol className="grid grid-cols-3 md:grid-cols-6">
        {PIPELINE_STAGES.map((s, i) => (
          <li key={s} className="relative border-r border-line px-4 py-2.5 last:border-r-0">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.05em] text-subtle">
              {i + 1}. {STAGE_LABEL[s]}
            </p>
            <p className={cn('mt-0.5 text-[22px] font-semibold tnum', s === 'paid' ? 'text-ok' : 'text-fg')}>{num(c[s])}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

// ─── Mark's inbox ──────────────────────────────────────────────────────

async function MarkInbox({ data, now, tab, selected }: { data: TeamData; now: number; tab: InboxTab; selected: string | null }) {
  const counts = inboxCounts(data.findings, now);
  const rows = data.findings
    .filter((f) => inInboxTab(f, tab, now))
    .sort((a, b) => Number(isWaiting(b, now) && b.needs_you) - Number(isWaiting(a, now) && a.needs_you) || Date.parse(b.updated_at) - Date.parse(a.updated_at));
  // A thread can be opened from any agent page, even if it is closed now.
  const current = (selected && data.findings.find((f) => f.id === selected)) || rows[0] || null;
  const messages = current && data.stored ? await listMessages(current.id) : null;
  const href = (patch: { tab?: InboxTab; f?: string }) => {
    const p = new URLSearchParams();
    const t = patch.tab ?? tab;
    if (t !== 'everything') p.set('tab', t);
    if (patch.f) p.set('f', patch.f);
    const s = p.toString();
    return s ? `/team/mark?${s}` : '/team/mark';
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-2 text-[14px] font-semibold">Inbox</h2>
        {counts.needs_you > 0 && <Badge tone="bad">{counts.needs_you} waiting for you</Badge>}
      </div>
      <nav aria-label="Inbox filters" className="flex flex-wrap gap-1 border-b border-line">
        {INBOX_TABS.map((t) => (
          <Link
            key={t}
            href={href({ tab: t })}
            aria-current={t === tab ? 'page' : undefined}
            className={cn(
              '-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-1.5 text-[12.5px] font-medium',
              t === tab ? 'border-accent text-fg' : 'border-transparent text-subtle hover:text-fg',
            )}
          >
            {INBOX_TAB_LABEL[t]}
            <span className={cn('rounded-full px-1.5 text-[10.5px] leading-4 tnum', t === tab ? 'bg-accent text-white' : 'bg-raised text-muted')}>{counts[t]}</span>
          </Link>
        ))}
      </nav>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,420px)_1fr]">
        <ul className="max-h-[72vh] divide-y divide-line overflow-auto rounded-lg border border-line bg-panel shadow-panel">
          {rows.length === 0 && <li className="px-4 py-6 text-center text-[12.5px] text-subtle">Nothing here.</li>}
          {rows.map((f) => {
            const on = current?.id === f.id;
            const wait = isWaiting(f, now);
            return (
              <li key={f.id}>
                <Link href={href({ f: f.id })} className={cn('flex gap-2.5 px-3 py-2.5 transition-colors', on ? 'bg-accent-soft' : 'even:bg-zebra hover:bg-hover')}>
                  <AgentAvatar agent={f.agent} size={24} />
                  <span className="min-w-0 flex-1">
                    <span className={cn('line-clamp-2 text-[12.5px] leading-snug', wait ? 'font-semibold text-fg' : 'text-muted')}>{f.title}</span>
                    <span className="mt-0.5 flex items-center gap-2 text-[11px] text-subtle">
                      {AGENTS[f.agent].name}
                      <span>·</span>
                      {relativeTime(Date.parse(f.updated_at), now)}
                      {f.needs_you && wait && <span className="font-semibold text-bad">Needs you</span>}
                      {f.status === 'approved' && <span className="font-semibold text-ok">Approved</span>}
                    </span>
                  </span>
                  <span className="text-[11px] text-subtle tnum">{f.confidence}%</span>
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="space-y-3">
          {current ? (
            <>
              <FindingCard f={current} now={now} preview={!data.stored} />
              <Panel title="Thread" description="Decisions and notes. Stays inside the console." bodyClassName="space-y-3 p-4">
                {messages && messages.ok && messages.rows.length > 0 ? (
                  <ol className="space-y-2">
                    {messages.rows.map((m) => (
                      <li key={m.id} className={cn('flex gap-2', m.author === 'founder' && 'flex-row-reverse')}>
                        {m.author === 'agent' ? (
                          <AgentAvatar agent={current.agent} size={22} />
                        ) : (
                          <span className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-md bg-fg text-[10px] font-semibold text-white">You</span>
                        )}
                        <div className={cn('max-w-[85%] rounded-lg border px-3 py-1.5 text-[12.5px]', m.author === 'founder' ? 'border-accent-line bg-accent-soft' : 'border-line bg-raised')}>
                          <p className="whitespace-pre-wrap">{m.body}</p>
                          <p className="mt-0.5 text-[10.5px] text-subtle">{relativeTime(Date.parse(m.created_at), now)}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-[12px] text-subtle">{data.stored ? 'No messages yet. “More info” asks the agent to spell out its evidence here.' : 'Threads are stored after the migration.'}</p>
                )}
                {data.stored && <ReplyForm id={current.id} />}
              </Panel>
            </>
          ) : (
            <Empty title="Inbox zero">Nothing open across the team.</Empty>
          )}
        </div>
      </div>
    </section>
  );
}
