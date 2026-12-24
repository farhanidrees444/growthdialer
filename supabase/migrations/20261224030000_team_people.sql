-- People who call in one team. Only adds; nothing that exists is changed or removed.
-- The team is the account of its owner. Everyone keeps their own leads and calls (user_id);
-- owners and managers read the calls of their people through the server, which checks this table.

create table if not exists public.team_people (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  email text not null,
  role text not null default 'rep' check (role in ('manager', 'rep')),
  status text not null default 'invited' check (status in ('invited', 'active', 'left')),
  -- Only a hash of the invitation link is kept.
  token_hash text,
  expires_at timestamptz,
  joined_at timestamptz,
  left_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists team_people_one_team on public.team_people (user_id) where status = 'active';
create unique index if not exists team_people_email on public.team_people (owner_id, lower(email)) where status in ('invited', 'active');
create unique index if not exists team_people_token on public.team_people (token_hash) where token_hash is not null;
create index if not exists team_people_owner on public.team_people (owner_id, status);

-- A person sees their own row, an owner sees the team. Nobody writes here except the server.
alter table public.team_people enable row level security;
drop policy if exists team_people_select on public.team_people;
create policy team_people_select on public.team_people for select to authenticated
  using (owner_id = (select auth.uid()) or user_id = (select auth.uid()));
revoke all on public.team_people from anon;
revoke insert, update, delete, truncate on public.team_people from authenticated;

-- A lead handed to a rep remembers who handed it over, so it can come back.
alter table public.leads add column if not exists given_by uuid references auth.users(id) on delete set null;
create index if not exists idx_leads_given_by on public.leads (user_id, given_by) where given_by is not null;

-- The older, unused members table let a person change their own role. This extra rule closes that.
drop policy if exists workspace_members_no_self_promotion on public.workspace_members;
create policy workspace_members_no_self_promotion on public.workspace_members as restrictive for update to authenticated
  using (auth_user_is_workspace_admin(workspace_id)) with check (auth_user_is_workspace_admin(workspace_id));
