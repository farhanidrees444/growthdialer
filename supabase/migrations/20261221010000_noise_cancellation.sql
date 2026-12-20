-- Per-user switch for server-side noise cancellation on calls. Off by default.
alter table public.user_settings add column if not exists noise_cancellation boolean not null default false;
notify pgrst, 'reload schema';
