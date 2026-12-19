import type { Metadata } from 'next';
import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { requireSession } from '@/lib/auth/session';
import { requestNow } from '@/lib/now';
import { listDoneReminders, listReminders, type Reminder } from '@/lib/data/store';
import { effectiveDueAt, reminderState, relativeTime, sortOpenReminders, type ReminderState } from '@/lib/logic/snooze';
import { dateTime } from '@/lib/logic/format';
import { Badge, Empty, Notice, PageHeader, Panel, type Tone } from '@/components/ui';
import {
  AddReminderButton,
  CompleteReminderButton,
  DeleteReminderButton,
  EditReminderButton,
  ReopenReminderButton,
  SnoozeMenu,
} from '@/components/reminders';

export const metadata: Metadata = { title: 'Reminders' };

const GROUPS: { state: ReminderState; label: string; tone: Tone }[] = [
  { state: 'overdue', label: 'Overdue', tone: 'bad' },
  { state: 'due', label: 'Due within 24 hours', tone: 'warn' },
  { state: 'upcoming', label: 'Upcoming', tone: 'info' },
  { state: 'snoozed', label: 'Snoozed', tone: 'neutral' },
];

function LinkOut({ href }: { href: string }) {
  const internal = href.startsWith('/');
  return internal ? (
    <Link href={href} className="inline-flex items-center gap-1 text-accent-text hover:underline">
      {href} <ExternalLink className="h-3 w-3" aria-hidden />
    </Link>
  ) : (
    <a href={href} target="_blank" rel="noreferrer noopener" className="inline-flex max-w-full items-center gap-1 truncate text-accent-text hover:underline">
      <span className="truncate">{href}</span> <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
    </a>
  );
}

function ReminderRow({ r, now }: { r: Reminder; now: number }) {
  const state = reminderState(r, now);
  return (
    <li className="flex flex-wrap items-start gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-medium text-fg">{r.title}</p>
        <p className="mt-0.5 text-[12px] text-subtle">
          {state === 'snoozed' && r.snoozed_until ? `Snoozed until ${dateTime(r.snoozed_until)}` : `Due ${dateTime(r.due_at)}`} ·{' '}
          {relativeTime(effectiveDueAt(r), now)}
        </p>
        {r.notes && <p className="mt-1 whitespace-pre-wrap text-[12.5px] text-muted">{r.notes}</p>}
        {r.link && (
          <p className="mt-1 text-[12px]">
            <LinkOut href={r.link} />
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <CompleteReminderButton id={r.id} />
        <SnoozeMenu id={r.id} />
        <EditReminderButton draft={{ id: r.id, title: r.title, dueAt: r.due_at, link: r.link, notes: r.notes }} />
        <DeleteReminderButton id={r.id} />
      </div>
    </li>
  );
}

export default async function RemindersPage() {
  await requireSession();
  const now = await requestNow();
  const [open, done] = await Promise.all([listReminders(false), listDoneReminders()]);
  const sorted = open.ok ? sortOpenReminders(open.rows) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Founder"
        title="Reminders"
        description="Meetings, follow-ups and anything you must not forget. Complete or snooze from here or from the bar at the top."
        actions={<AddReminderButton />}
      />
      {!open.ok ? (
        <Notice>{open.message}</Notice>
      ) : sorted.length === 0 ? (
        <Empty title="No open reminders">Add one for your next demo call, a customer follow-up or a renewal date.</Empty>
      ) : (
        GROUPS.map((g) => {
          const rows = sorted.filter((r) => reminderState(r, now) === g.state);
          if (rows.length === 0) return null;
          return (
            <Panel key={g.state} title={g.label} actions={<Badge tone={g.tone}>{rows.length}</Badge>} bodyClassName="p-0">
              <ul className="divide-y divide-line">
                {rows.map((r) => (
                  <ReminderRow key={r.id} r={r} now={now} />
                ))}
              </ul>
            </Panel>
          );
        })
      )}
      {done.ok && done.rows.length > 0 && (
        <Panel title="Recently completed" description="Last 30." bodyClassName="p-0">
          <ul className="divide-y divide-line">
            {done.rows.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-2.5">
                <p className="min-w-0 flex-1 truncate text-[13px] text-subtle line-through">{r.title}</p>
                <span className="shrink-0 font-mono text-[11px] text-subtle">{r.done_at ? relativeTime(Date.parse(r.done_at), now) : ''}</span>
                <ReopenReminderButton id={r.id} />
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}
