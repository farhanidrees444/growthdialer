-- Sequences for single-user accounts: the app reads and writes sequences by
-- user, but the tables were still workspace-only. Additive: no data is removed
-- and the existing workspace policies stay.

alter table public.sequences
  add column if not exists user_id uuid references auth.users(id) on delete cascade;

-- Existing sequences belong to whoever created them; otherwise to the workspace owner.
update public.sequences set user_id = created_by where user_id is null and created_by is not null;
update public.sequences s set user_id = w.owner_id
  from public.workspaces w
  where s.user_id is null and w.id = s.workspace_id;

alter table public.sequences alter column workspace_id drop not null;
alter table public.sequence_enrollments alter column workspace_id drop not null;

create index if not exists idx_sequences_user on public.sequences (user_id);
create index if not exists idx_sequence_enrollments_user_due
  on public.sequence_enrollments (enrolled_by, next_action_at) where status = 'active';

drop policy if exists "sequences_user_all" on public.sequences;
create policy "sequences_user_all" on public.sequences
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "sequence_steps_user_all" on public.sequence_steps;
create policy "sequence_steps_user_all" on public.sequence_steps
  for all
  using (sequence_id in (select id from public.sequences where user_id = auth.uid()))
  with check (sequence_id in (select id from public.sequences where user_id = auth.uid()));

drop policy if exists "sequence_enrollments_user_all" on public.sequence_enrollments;
create policy "sequence_enrollments_user_all" on public.sequence_enrollments
  for all
  using (enrolled_by = auth.uid())
  with check (
    enrolled_by = auth.uid()
    and sequence_id in (select id from public.sequences where user_id = auth.uid())
  );

notify pgrst, 'reload schema';
