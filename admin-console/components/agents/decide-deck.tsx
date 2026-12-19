'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, ArrowUp, Clock, Loader2 } from 'lucide-react';
import { decideFinding } from '@/lib/data/agent-actions';
import { AGENTS, CATEGORY_LABEL, type FindingRow } from '@/lib/logic/agents';
import { toast } from '@/components/kit';
import { btn } from '@/components/ui';
import { cn } from '@/lib/cn';

type Card = Pick<FindingRow, 'id' | 'agent' | 'kind' | 'category' | 'title' | 'details_md' | 'draft_md' | 'proposal' | 'evidence' | 'confidence' | 'needs_you' | 'subject_ref'> & { subjectHref: string | null };
type Move = 'approve' | 'reject' | 'info' | 'snooze';

const SWIPE_PX = 90;

/**
 * One card at a time. → approve (do it), ← reject, ↑ need more info,
 * S snooze a day. Swipe works the same on touch. Each decision is stored
 * (status + a line in the thread); nothing is sent.
 */
export function DecideDeck({ cards, preview }: { cards: Card[]; preview: boolean }) {
  const router = useRouter();
  const [queue, setQueue] = useState(cards);
  const [done, setDone] = useState(0);
  const [busy, setBusy] = useState(false);
  const [, start] = useTransition();
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const card = queue[0] ?? null;

  const decideMove = useCallback(
    async (move: Move) => {
      if (!card || busy) return;
      if (preview) {
        toast.error('Preview only: run the agents migration to store decisions.');
        return;
      }
      setBusy(true);
      try {
        const res = await decideFinding(card.id, move, move === 'snooze' ? { option: '1d' } : undefined);
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast(move === 'approve' ? 'Approved: draft only, nothing sent' : move === 'reject' ? 'Rejected' : move === 'info' ? 'Asked for more info (see the thread)' : 'Snoozed 1 day');
        setQueue((q) => q.slice(1));
        setDone((n) => n + 1);
      } finally {
        setBusy(false);
        setDrag(null);
      }
    },
    [card, busy, preview],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'ArrowRight') decideMove('approve');
      else if (e.key === 'ArrowLeft') decideMove('reject');
      else if (e.key === 'ArrowUp') decideMove('info');
      else if (e.key.toLowerCase() === 's') decideMove('snooze');
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [decideMove]);

  if (!card) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-line bg-panel p-8 text-center shadow-panel">
        <p className="text-[16px] font-semibold">All caught up</p>
        <p className="mt-1 text-[13px] text-muted">{done > 0 ? `You decided ${done} item${done === 1 ? '' : 's'}.` : 'Nothing is waiting for a decision.'}</p>
        <div className="mt-4 flex justify-center gap-2">
          <Link href="/team/mark" className={cn(btn.base, btn.secondary, btn.sm)}>
            Open Mark’s inbox
          </Link>
          <button type="button" className={cn(btn.base, btn.ghost, btn.sm)} onClick={() => start(() => router.refresh())}>
            Reload
          </button>
        </div>
      </div>
    );
  }

  const a = AGENTS[card.agent];
  const dx = drag?.x ?? 0;
  const dy = drag?.y ?? 0;
  const hint = dx > SWIPE_PX / 2 ? 'approve' : dx < -SWIPE_PX / 2 ? 'reject' : dy < -SWIPE_PX / 2 ? 'info' : null;
  const facts = Object.entries(card.evidence ?? {}).filter(([, v]) => v !== null && v !== undefined && v !== '').slice(0, 8);

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <div className="flex items-center justify-between text-[12px] text-subtle">
        <span className="tnum">
          {queue.length} left{done > 0 && ` · ${done} decided`}
        </span>
        <span className="hidden sm:inline">← reject · ↑ more info · → approve · S snooze 1 day</span>
      </div>
      <article
        className={cn(
          'touch-none select-none rounded-xl border-2 bg-panel shadow-pop transition-colors',
          hint === 'approve' ? 'border-ok' : hint === 'reject' ? 'border-bad' : hint === 'info' ? 'border-accent' : 'border-line',
        )}
        style={{ transform: `translate(${dx}px, ${Math.min(0, dy)}px) rotate(${dx / 30}deg)`, transition: drag ? 'none' : 'transform 160ms ease-out' }}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('a,button,summary')) return;
          origin.current = { x: e.clientX, y: e.clientY };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!origin.current) return;
          setDrag({ x: e.clientX - origin.current.x, y: e.clientY - origin.current.y });
        }}
        onPointerUp={() => {
          origin.current = null;
          if (dx > SWIPE_PX) decideMove('approve');
          else if (dx < -SWIPE_PX) decideMove('reject');
          else if (dy < -SWIPE_PX) decideMove('info');
          else setDrag(null);
        }}
        onPointerCancel={() => {
          origin.current = null;
          setDrag(null);
        }}
      >
        <header className="flex items-center gap-2.5 border-b border-line px-5 py-3">
          <span className="grid h-8 w-8 place-items-center rounded-md text-[14px] font-semibold text-white" style={{ background: a.color }} aria-hidden>
            {a.name[0]}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold">
              {a.name} <span className="font-normal text-subtle">· {a.role}</span>
            </p>
            <p className="text-[11.5px] text-subtle">{CATEGORY_LABEL[card.category]}</p>
          </div>
          <div className="text-right">
            <p className="text-[22px] font-semibold leading-none tnum">{card.confidence}%</p>
            <p className="text-[10.5px] uppercase tracking-[0.06em] text-subtle">confidence</p>
          </div>
        </header>
        <div className="space-y-3 px-5 py-4">
          <h2 className="text-[17px] font-semibold leading-snug">{card.title}</h2>
          {card.proposal && (
            <p className="rounded-md bg-accent-soft px-3 py-2 text-[13px] text-fg">
              <span className="font-semibold">Proposal: </span>
              {card.proposal}
            </p>
          )}
          {card.details_md && <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-muted">{card.details_md.replace(/\*\*/g, '')}</p>}
          {facts.length > 0 && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-subtle">Evidence</p>
              <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[12px]">
                {facts.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-subtle">{k.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()}</dt>
                    <dd className="truncate font-mono text-[11.5px] text-fg">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          {card.draft_md && (
            <details className="rounded-md border border-line bg-raised">
              <summary className="cursor-pointer px-3 py-1.5 text-[12px] font-medium text-muted">Draft message (will draft only, nothing is sent)</summary>
              <pre className="whitespace-pre-wrap border-t border-line px-3 py-2 font-sans text-[12.5px]">{card.draft_md}</pre>
            </details>
          )}
          {card.subjectHref && (
            <Link href={card.subjectHref} className="inline-block text-[12px] font-medium text-accent-text hover:underline">
              View user →
            </Link>
          )}
        </div>
      </article>
      <div className="grid grid-cols-4 gap-2">
        <button type="button" disabled={busy} onClick={() => decideMove('reject')} className={cn(btn.base, 'h-10 border border-bad/30 bg-panel text-bad hover:bg-bad-soft')}>
          <ArrowLeft className="h-4 w-4" aria-hidden /> Reject
        </button>
        <button type="button" disabled={busy} onClick={() => decideMove('info')} className={cn(btn.base, btn.secondary, 'h-10')}>
          <ArrowUp className="h-4 w-4" aria-hidden /> More info
        </button>
        <button type="button" disabled={busy} onClick={() => decideMove('snooze')} className={cn(btn.base, btn.secondary, 'h-10')}>
          <Clock className="h-4 w-4" aria-hidden /> Snooze 1d
        </button>
        <button type="button" disabled={busy} onClick={() => decideMove('approve')} className={cn(btn.base, 'h-10 bg-ok text-white hover:bg-[#15803d]')}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ArrowRight className="h-4 w-4" aria-hidden />} Approve
        </button>
      </div>
      <p className="text-center text-[11.5px] text-subtle">Approve means “yes, do it”: the item stays on your list with its draft. Nothing is sent or changed in the product.</p>
    </div>
  );
}
