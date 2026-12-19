'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from '@/components/kit';
import { ChevronDown, Loader2, Mail } from 'lucide-react';
import { Badge, btn, inputCls, toneOf } from '@/components/ui';
import { LEAD_STATUSES, LEAD_STATUS_TONE, leadSourceLabel } from '@/lib/logic/helpers';
import type { MarketingLead } from '@/lib/data/store';
import { updateLead } from '@/lib/data/actions';
import { cn } from '@/lib/cn';

function when(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '—';
  return new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

const pillBtn = cn(btn.base, btn.secondary, btn.sm);

function LeadRow({ lead, notesSupported, defaultOpen }: { lead: MarketingLead; notesSupported: boolean; defaultOpen: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [notes, setNotes] = useState(lead.notes ?? '');
  const [pending, start] = useTransition();
  const status = lead.status ?? 'new';

  const save = (patch: { status?: string; notes?: string }, msg: string) =>
    start(async () => {
      const res = await updateLead(lead.id, patch);
      if (!res.ok) return void toast.error(res.error);
      toast(msg);
      router.refresh();
    });

  return (
    <li id={`lead-${lead.id}`} className={cn('scroll-mt-32', open && 'bg-raised/50')}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-4 py-3 text-left outline-none transition-colors hover:bg-hover "
      >
        <Badge tone={toneOf(LEAD_STATUS_TONE[status])}>{status}</Badge>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-medium text-fg">
            {lead.name} <span className="font-normal text-muted">· {lead.company}</span>
            {lead.team_size && <span className="font-normal text-subtle"> · {lead.team_size}</span>}
          </p>
          <p className="truncate text-[12px] text-subtle">
            {lead.intent === 'demo' ? 'Demo request' : 'Sales enquiry'} · {leadSourceLabel(lead)} · {lead.email}
          </p>
        </div>
        <span className="hidden shrink-0 text-[12px] tabular-nums text-subtle sm:block">{when(lead.created_at)}</span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-subtle transition-transform', open && 'rotate-180')} aria-hidden />
      </button>

      {open && (
        <div className="grid gap-4 px-4 pb-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="space-y-3">
            <p className="whitespace-pre-wrap rounded-md border border-line bg-sunken p-3 text-[13px] leading-relaxed text-fg">
              {lead.message}
            </p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[12px]">
              {[
                ['Page', lead.page_url],
                ['Referrer', lead.referrer],
                ['utm_source', lead.utm_source],
                ['utm_medium', lead.utm_medium],
                ['utm_campaign', lead.utm_campaign],
                ['utm_term', lead.utm_term],
                ['utm_content', lead.utm_content],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-subtle">{k}</dt>
                    <dd className="truncate text-muted">{v}</dd>
                  </div>
                ))}
            </dl>
          </div>
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1">
              {LEAD_STATUSES.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={pending || s === status}
                  onClick={() => save({ status: s }, `Marked ${s}`)}
                  className={cn(
                    pillBtn,
                    s === status && 'border-accent-line bg-accent-soft text-accent-text disabled:opacity-100',
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
            {notesSupported ? (
              <div className="space-y-2">
                <textarea className={cn(inputCls, 'h-auto py-2')}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={4}
                  maxLength={10_000}
                  placeholder="Notes: call outcome, next step, objections…"
                  aria-label={`Notes for ${lead.name}`}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className={pillBtn}
                    disabled={pending || notes === (lead.notes ?? '')}
                    onClick={() => save({ notes }, 'Notes saved')}
                  >
                    {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
                    Save notes
                  </button>
                  <a href={`mailto:${lead.email}`} className={pillBtn}>
                    <Mail className="h-3.5 w-3.5" aria-hidden /> Email
                  </a>
                </div>
              </div>
            ) : (
              <p className="text-[12px] text-subtle">Notes need the notes column on marketing_leads (admin panel migration).</p>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

export function LeadInbox({ leads, openId }: { leads: MarketingLead[]; openId?: string | null }) {
  // The notes column only exists after the admin migration; select('*') tells us.
  const notesSupported = leads.length === 0 || leads.some((l) => 'notes' in l);
  return (
    <ul className="divide-y divide-line">
      {leads.map((l) => (
        <LeadRow key={l.id} lead={l} notesSupported={notesSupported} defaultOpen={openId === l.id} />
      ))}
    </ul>
  );
}
