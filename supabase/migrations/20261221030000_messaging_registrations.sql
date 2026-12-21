-- Text messaging registration (A2P 10DLC): one application per user, in the user's own business name.
-- Users read their own row; all writes go through the server.
create table if not exists public.messaging_registrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  status text not null default 'draft'
    check (status in ('draft','ready','brand_pending','brand_failed','campaign_pending','approved','rejected')),
  business jsonb not null default '{}'::jsonb,
  use_case jsonb not null default '{}'::jsonb,
  provider_brand_id text,
  provider_campaign_id text,
  status_reason text,
  submitted_at timestamptz,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.messaging_registrations enable row level security;
drop policy if exists messaging_registrations_select_own on public.messaging_registrations;
create policy messaging_registrations_select_own on public.messaging_registrations
  for select using (auth.uid() = user_id);
notify pgrst, 'reload schema';
