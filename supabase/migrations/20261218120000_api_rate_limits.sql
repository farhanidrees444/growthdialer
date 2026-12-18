-- General-purpose fixed-window API rate limiting (used by lib/security/rate-limit.ts).
-- Only the service role may touch the counters; the app calls the RPC server-side.

CREATE TABLE IF NOT EXISTS public.api_rate_limits (
  bucket_key   text        NOT NULL,
  window_start timestamptz NOT NULL,
  hits         integer     NOT NULL DEFAULT 0,
  expires_at   timestamptz NOT NULL,
  PRIMARY KEY (bucket_key, window_start)
);

CREATE INDEX IF NOT EXISTS api_rate_limits_expires_at_idx ON public.api_rate_limits (expires_at);

ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;
-- No policies: anon/authenticated have no access. service_role bypasses RLS.
REVOKE ALL ON public.api_rate_limits FROM PUBLIC, anon, authenticated;

-- Atomically count one hit against (key, current window) and return the new count.
CREATE OR REPLACE FUNCTION public.api_rate_limit_hit(
  p_key text,
  p_window_seconds integer
) RETURNS TABLE (hits integer, reset_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_window_start timestamptz;
  v_expires_at   timestamptz;
BEGIN
  IF p_key IS NULL OR length(p_key) = 0 OR length(p_key) > 512 THEN
    RAISE EXCEPTION 'invalid rate limit key';
  END IF;
  IF p_window_seconds IS NULL OR p_window_seconds < 1 OR p_window_seconds > 86400 THEN
    RAISE EXCEPTION 'invalid rate limit window';
  END IF;

  v_window_start := to_timestamp(floor(extract(epoch FROM now()) / p_window_seconds) * p_window_seconds);
  v_expires_at   := v_window_start + make_interval(secs => p_window_seconds);

  RETURN QUERY
  INSERT INTO public.api_rate_limits AS r (bucket_key, window_start, hits, expires_at)
  VALUES (p_key, v_window_start, 1, v_expires_at)
  ON CONFLICT (bucket_key, window_start)
  DO UPDATE SET hits = r.hits + 1
  RETURNING r.hits, r.expires_at;

  -- Opportunistic cleanup of expired windows (~1% of calls).
  IF random() < 0.01 THEN
    DELETE FROM public.api_rate_limits WHERE expires_at < now() - interval '1 hour';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.api_rate_limit_hit(text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.api_rate_limit_hit(text, integer) TO service_role;
