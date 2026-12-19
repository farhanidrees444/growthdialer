/** Server-safe AI Team bits: avatar, run grid, confidence. */
import { AGENTS, type AgentId, type GridCell } from '@/lib/logic/agents';
import { cn } from '@/lib/cn';

export function AgentAvatar({ agent, size = 32, className }: { agent: AgentId; size?: number; className?: string }) {
  const a = AGENTS[agent];
  return (
    <span
      aria-hidden
      className={cn('inline-grid shrink-0 place-items-center rounded-md font-semibold text-white', className)}
      style={{ width: size, height: size, background: a.color, fontSize: Math.round(size * 0.45) }}
    >
      {a.name[0]}
    </span>
  );
}

const CELL: Record<GridCell['status'], string> = {
  ok: 'bg-ok',
  error: 'bg-bad',
  running: 'bg-warn',
  none: 'bg-line',
};

/** 14 squares, oldest left; green = ran fine, red = failed, grey = no run. */
export function RunGrid({ cells, size = 14 }: { cells: GridCell[]; size?: number }) {
  return (
    <div className="flex items-center gap-[3px]" role="img" aria-label={`Run history: ${cells.filter((c) => c.status === 'ok').length} good days, ${cells.filter((c) => c.status === 'error').length} failed`}>
      {cells.map((c) => (
        <span
          key={c.day}
          title={`${c.day}: ${c.status === 'none' ? 'no run' : `${c.status}${c.runs > 1 ? ` (${c.runs} runs)` : ''}`}`}
          className={cn('inline-block rounded-[2px]', CELL[c.status])}
          style={{ width: size, height: size }}
        />
      ))}
    </div>
  );
}

export function Confidence({ value }: { value: number }) {
  const tone = value >= 80 ? 'bg-ok' : value >= 60 ? 'bg-warn' : 'bg-subtle';
  return (
    <span className="inline-flex items-center gap-1.5 text-[11.5px] text-muted tnum" title="Agent confidence">
      <span className="relative inline-block h-1.5 w-10 overflow-hidden rounded-full bg-line">
        <span className={cn('absolute inset-y-0 left-0 rounded-full', tone)} style={{ width: `${value}%` }} />
      </span>
      {value}%
    </span>
  );
}
