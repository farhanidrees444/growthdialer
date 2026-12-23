-- Text messages for the version 2 app: one row per message, owned by a user.
-- Users read their own rows; every write goes through the server.
create table if not exists public.text_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  direction text not null check (direction in ('incoming', 'outgoing')),
  our_number text not null,
  their_number text not null,
  body text not null,
  status text not null default 'queued'
    check (status in ('queued', 'sent', 'delivered', 'failed', 'received')),
  fail_reason text,
  provider_message_id text unique,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists text_messages_thread
  on public.text_messages (user_id, their_number, created_at desc);
alter table public.text_messages enable row level security;
drop policy if exists text_messages_select_own on public.text_messages;
create policy text_messages_select_own on public.text_messages
  for select using (auth.uid() = user_id);

-- People who asked a user to stop texting them.
create table if not exists public.text_opt_outs (
  user_id uuid not null references auth.users(id) on delete cascade,
  phone text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, phone)
);
alter table public.text_opt_outs enable row level security;
drop policy if exists text_opt_outs_select_own on public.text_opt_outs;
create policy text_opt_outs_select_own on public.text_opt_outs
  for select using (auth.uid() = user_id);
notify pgrst, 'reload schema';
