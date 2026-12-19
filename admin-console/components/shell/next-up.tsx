'use client';

import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { reminderOutcome } from '@/lib/data/actions';
import { useAction } from '@/components/kit';
import { CompleteReminderButton, EditReminderButton, SnoozeMenu } from '@/components/reminders';

const quick = 'inline-flex h-7 items-center gap-1 rounded-md border border-white/25 bg-white/10 px-2 text-[12px] font-medium text-white transition-colors hover:bg-white/20 disabled:opacity-50';

function OutcomeButton({ id, outcome, label, title }: { id: string; outcome: string; label: string; title: string }) {
  const { pending, run } = useAction();
  return (
    <button type="button" title={title} className={quick} disabled={pending} onClick={() => run(() => reminderOutcome(id, outcome), `${label}: saved`)}>
      {pending && <Loader2 className="h-3 w-3 animate-spin" aria-hidden />}
      {label}
    </button>
  );
}

export interface NextUpReminder {
  id: string;
  title: string;
  dueAt: string;
  link: string | null;
  notes: string | null;
  /** e.g. "Overdue 2h ago" / "Due in 20m". */
  when: string;
  overdue: boolean;
  more: number;
}

/**
 * The red "next meeting / next reminder" bar: meeting outcomes on the left
 * (each logs a note and, where it makes sense, creates the follow-up),
 * complete / snooze / open on the right.
 */
export function NextUpBar({ r }: { r: NextUpReminder }) {
  const link = r.link && r.link.startsWith('/') ? r.link : null;
  const isCustomer = link?.startsWith('/customers/') ?? false;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 bg-bad px-4 py-1.5 text-white lg:px-6">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-semibold">
          <span className="mr-2 rounded-sm bg-white/20 px-1.5 py-px text-[10.5px] font-semibold uppercase tracking-[0.06em]">{r.overdue ? 'Overdue' : 'Next'}</span>
          {r.title}
        </p>
        <p className="text-[11.5px] text-white/80">
          {r.when}
          {r.more > 0 && ` · ${r.more} more due`}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <OutcomeButton id={r.id} outcome="late" label="Late" title="They are running late: snooze 10 minutes" />
        <EditReminderButton draft={{ id: r.id, title: r.title, dueAt: r.dueAt, link: r.link, notes: r.notes }} label="Reschedule" className={quick} />
        <OutcomeButton id={r.id} outcome="no_show" label="No show" title="Close it and add a follow-up for tomorrow" />
        <OutcomeButton id={r.id} outcome="after_demo" label="After demo" title="Close it and add “send recap” in 2 hours" />
        <OutcomeButton id={r.id} outcome="demo" label="Demo" title="Demo held: close it and add a check-in in 2 days" />
        {isCustomer && (
          <Link href={link!} className={quick}>
            Profile
          </Link>
        )}
      </div>
      <span aria-hidden className="hidden h-5 w-px bg-white/30 md:block" />
      <div className="flex flex-wrap items-center gap-1">
        <CompleteReminderButton id={r.id} />
        <SnoozeMenu id={r.id} />
        {link && !isCustomer && (
          <Link href={link} className={quick}>
            View user
          </Link>
        )}
        <Link href="/reminders" className={quick}>
          View all
        </Link>
      </div>
    </div>
  );
}
