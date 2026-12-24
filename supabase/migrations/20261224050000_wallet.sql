-- Prepaid calling balance. Calls outside the plan (other countries, or past the plan's minutes) are paid from it.
-- Additive: no existing row changes. Only the server writes; an owner may read their own balance and entries.
alter table public.usage_costs add column if not exists country text;
alter table public.usage_costs add column if not exists counted_seconds integer not null default 0;
alter table public.usage_costs add column if not exists charged numeric(12,4) not null default 0;
-- A call has several legs at the service; its minutes count once.
create unique index if not exists usage_costs_counted_once on public.usage_costs (call_id) where counted_seconds > 0;

create table if not exists public.wallets (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  balance numeric(12,4) not null default 0,
  auto_top_up boolean not null default false,
  top_up_below numeric(12,2),
  top_up_amount numeric(12,2),
  updated_at timestamptz not null default now()
);
create table if not exists public.wallet_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('top_up', 'call', 'text', 'number', 'adjust')),
  -- Money in is positive, money out is negative.
  amount numeric(12,4) not null,
  -- The same payment or call never lands twice.
  ref text not null unique,
  call_id uuid references public.calls(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists wallet_entries_owner_time on public.wallet_entries (owner_id, created_at desc);

alter table public.wallets enable row level security;
alter table public.wallet_entries enable row level security;
drop policy if exists wallets_read_own on public.wallets;
create policy wallets_read_own on public.wallets for select using (owner_id = auth.uid());
drop policy if exists wallet_entries_read_own on public.wallet_entries;
create policy wallet_entries_read_own on public.wallet_entries for select using (owner_id = auth.uid());

-- One entry and the new balance in one step. Returns the balance; a repeated ref changes nothing.
create or replace function public.wallet_apply(p_owner uuid, p_user uuid, p_kind text, p_amount numeric, p_ref text, p_call uuid, p_note text)
returns numeric language plpgsql security definer set search_path = public as $$
declare bal numeric;
begin
  insert into wallet_entries (owner_id, user_id, kind, amount, ref, call_id, note)
  values (p_owner, p_user, p_kind, p_amount, p_ref, p_call, p_note)
  on conflict (ref) do nothing;
  if not found then
    select balance into bal from wallets where owner_id = p_owner;
    return coalesce(bal, 0);
  end if;
  insert into wallets (owner_id, balance) values (p_owner, p_amount)
  on conflict (owner_id) do update set balance = wallets.balance + excluded.balance, updated_at = now()
  returning balance into bal;
  return bal;
end $$;
revoke all on function public.wallet_apply(uuid, uuid, text, numeric, text, uuid, text) from public, anon, authenticated;
grant execute on function public.wallet_apply(uuid, uuid, text, numeric, text, uuid, text) to service_role;

-- Seconds of calls inside the plan's home countries since a moment (the first of the month).
create or replace function public.usage_home_seconds(p_user uuid, p_from timestamptz)
returns bigint language sql stable security definer set search_path = public as $$
  select coalesce(sum(counted_seconds), 0)::bigint from usage_costs
  where user_id = p_user and created_at >= p_from and country in ('US', 'CA');
$$;
revoke all on function public.usage_home_seconds(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.usage_home_seconds(uuid, timestamptz) to service_role;
