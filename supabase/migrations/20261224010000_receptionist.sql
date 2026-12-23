-- The receptionist answers when nobody can, and takes a message. Off until the owner turns it on.
alter table public.user_settings add column if not exists receptionist_enabled boolean not null default false;
alter table public.user_settings add column if not exists receptionist_business text;
alter table public.user_settings add column if not exists receptionist_notes text;
