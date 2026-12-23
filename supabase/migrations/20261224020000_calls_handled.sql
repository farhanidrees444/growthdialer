-- "Mark as done": the user clears a caller from the list of people who wait, without calling back.
alter table public.calls add column if not exists handled_at timestamptz;
