-- New users start with call recording off (record on demand).
-- Existing rows are not changed: each user keeps the mode they chose.
alter table public.user_settings alter column recording_mode set default 'manual';
