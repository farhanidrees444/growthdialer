-- What each call or text cost us, as the voice service reports it. Read by the server only;
-- nothing here is charged to anyone. Additive: no existing row changes.
alter table public.calls add column if not exists provider_cost numeric(12,6);

create table if not exists public.usage_costs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('call', 'text', 'number')),
  call_id uuid references public.calls(id) on delete set null,
  -- One row per leg or message at the service, so the same report never counts twice.
  provider_ref text not null unique,
  provider_cost numeric(12,6) not null,
  currency text not null default 'USD',
  billed_seconds integer,
  parts jsonb,
  created_at timestamptz not null default now()
);
create index if not exists usage_costs_user_time on public.usage_costs (user_id, created_at desc);
create index if not exists usage_costs_call on public.usage_costs (call_id);
alter table public.usage_costs enable row level security;
-- No policies: only the server's own key reads or writes.
