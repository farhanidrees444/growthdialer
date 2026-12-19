import { Bell, CalendarClock, CheckCircle2, ExternalLink } from 'lucide-react';
import { SectionCard } from '@/components/ui/section-card';
import { StatusBadge } from '@/components/ui/status-badge';
import {
  AddReminderButton,
  CompleteReminderButton,
  DeleteReminderButton,
  EditReminderButton,
  ReopenReminderButton,
  SnoozeMenu,
} from '@/components/admin/reminder-controls';
import { AdminPage, EmptyState, TableNotice } from '@/components/admin/ui';
import { requestNow, requireAdminPage } from '@/lib/admin/guard';
import { listDoneReminders, listReminders, type Reminder } from '@/lib/admin/store';
import { effectiveDueAt, reminderState, relativeTime, sortOpenReminders, type ReminderState } from '@/lib/admin/snooze';
import { dateTime } from '@/lib/admin/format';

export const metadata = { title: 'Reminders' };

const STATE_TONE: Record<ReminderState, 'danger' | 'warn' | 'info' | 'neutral' | 'success'> = {
  overdue: 'danger',
  due: 'warn',
  upcoming: 'info',
  snoozed: 'neutral',
  done: 'success',
};

function ReminderItem({ r, now }: { r: Reminder; now: number }) {
  const state = reminderState(r, now);
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <StatusBadge tone={STATE_TONE[state]} className="mt-0.5">
          {state}
        </StatusBadge>
        <div className="min-w-0">
          <p className="text-[13.5px] font-medium text-gd-fg">{r.title}</p>
          <p className="mt-0.5 text-[12px] text-gd-fg-subtle">
            {state === 'done'
              ? `Completed ${dateTime(r.done_at)}`
              : state === 'snoozed'
                ? `Snoozed until ${dateTime(r.snoozed_until)} (${relativeTime(effectiveDueAt(r), now)})`
                : `Due ${dateTime(r.due_at)} (${relativeTime(effectiveDueAt(r), now)})`}
            {r.link && (
              <>
                {' · '}
                <a href={r.link} className="inline-flex items-center gap-0.5 text-gd-fg-muted hover:text-gd-fg hover:underline">
                  link <ExternalLink className="h-3 w-3" aria-hidden />
                </a>
              </>
            )}
          </p>
          {r.notes && <p className="mt-1 whitespace-pre-wrap text-[12.5px] text-gd-fg-muted">{r.notes}</p>}
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-[70px] sm:pl-0">
        {state === 'done' ? (
          <ReopenReminderButton id={r.id} />
        ) : (
          <>
            <CompleteReminderButton id={r.id} />
            <SnoozeMenu id={r.id} />
            <EditReminderButton draft={{ id: r.id, title: r.title, dueAt: r.due_at, link: r.link, notes: r.notes }} />
          </>
        )}
        <DeleteReminderButton id={r.id} />
      </div>
    </li>
  );
}

export default async function RemindersPage() {
  await requireAdminPage();
  const now = await requestNow();
  const [open, done] = await Promise.all([listReminders(false), listDoneReminders()]);

  const sorted = open.ok ? sortOpenReminders(open.rows) : [];
  const attention = sorted.filter((r) => ['overdue', 'due'].includes(reminderState(r, now)));
  const later = sorted.filter((r) => reminderState(r, now) === 'upcoming');
  const snoozed = sorted.filter((r) => reminderState(r, now) === 'snoozed');

  return (
    <AdminPage
      title="Reminders & meetings"
      icon={Bell}
      description="Follow-ups and to-dos with snooze (1h … 1y or a custom time). Due items show in the bar at the top of every admin page."
      actions={<AddReminderButton />}
    >
      {!open.ok ? (
        <TableNotice message={open.message} />
      ) : (
        <>
          <SectionCard title={`Needs attention · ${attention.length}`} icon={Bell} description="Overdue or due within 24 hours." flush>
            {attention.length === 0 ? (
              <div className="flex items-center gap-2.5 px-4 py-5 text-[13px] text-gd-fg-muted">
                <CheckCircle2 className="h-4 w-4 text-gd-success" aria-hidden /> Nothing due right now.
              </div>
            ) : (
              <ul className="divide-y divide-gd-line">
                {attention.map((r) => (
                  <ReminderItem key={r.id} r={r} now={now} />
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title={`Upcoming · ${later.length}`} icon={CalendarClock} flush>
            {later.length === 0 ? (
              <p className="px-4 py-4 text-[13px] text-gd-fg-subtle">No upcoming reminders.</p>
            ) : (
              <ul className="divide-y divide-gd-line">
                {later.map((r) => (
                  <ReminderItem key={r.id} r={r} now={now} />
                ))}
              </ul>
            )}
          </SectionCard>

          {snoozed.length > 0 && (
            <SectionCard title={`Snoozed · ${snoozed.length}`} icon={CalendarClock} flush>
              <ul className="divide-y divide-gd-line">
                {snoozed.map((r) => (
                  <ReminderItem key={r.id} r={r} now={now} />
                ))}
              </ul>
            </SectionCard>
          )}

          {done.ok && done.rows.length > 0 && (
            <SectionCard title="Recently completed" icon={CheckCircle2} description="Last 30." flush>
              <ul className="divide-y divide-gd-line">
                {done.rows.map((r) => (
                  <ReminderItem key={r.id} r={r} now={now} />
                ))}
              </ul>
            </SectionCard>
          )}
        </>
      )}

      <SectionCard id="meetings" title="Meetings" icon={CalendarClock} className="scroll-mt-28">
        <EmptyState icon={CalendarClock} title="Connect a booking calendar">
          No booking calendar is connected, so there are no meetings to show. Once one is connected (Cal.com or Calendly webhooks into a meetings
          table), the next demo appears in the top bar with quick actions: Late, Reschedule, No show, After demo, Demo. Until then, add a reminder
          for each booked call.
        </EmptyState>
      </SectionCard>
    </AdminPage>
  );
}
