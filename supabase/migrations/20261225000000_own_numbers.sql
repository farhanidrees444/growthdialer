-- A person's own phone number, confirmed with a code, to call from when they have no business number (the free trial).
-- Additive: a new table only. The server writes; a person may read their own row.
create table if not exists public.own_numbers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  phone_number text not null check (phone_number ~ '^\+[1-9][0-9]{6,14}$'),
  status text not null default 'pending' check (status in ('pending', 'verified')),
  sent_at timestamptz not null default now(),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);
-- A confirmed number belongs to one account.
create unique index if not exists own_numbers_one_account on public.own_numbers (phone_number) where status = 'verified';
alter table public.own_numbers enable row level security;
drop policy if exists own_numbers_read_own on public.own_numbers;
create policy own_numbers_read_own on public.own_numbers for select using (user_id = auth.uid());
revoke insert, update, delete on public.own_numbers from anon, authenticated;
