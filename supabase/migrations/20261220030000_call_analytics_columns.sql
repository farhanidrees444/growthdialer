-- Production call_analytics was created before these columns existed.
alter table public.call_analytics add column if not exists talking_points jsonb;
alter table public.call_analytics add column if not exists objections jsonb;
alter table public.call_analytics add column if not exists buying_signals jsonb;
alter table public.call_analytics add column if not exists next_steps text;
alter table public.call_analytics add column if not exists suggested_disposition text;
alter table public.call_analytics add column if not exists ai_model_used text;
alter table public.call_analytics add column if not exists processing_time_ms integer;
notify pgrst, 'reload schema';
