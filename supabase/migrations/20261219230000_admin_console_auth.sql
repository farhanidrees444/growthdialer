-- GrowthDialer Founder Console (admin.growthdialer.com): founder-only credentials.
--
-- Separate from product logins (auth.users). Exactly one row (id = 1):
-- the founder's email, bcrypt password hash, AES-GCM encrypted TOTP secret,
-- HMAC hashes of the one-time recovery codes, and lockout state.
--
-- Internal: RLS on with NO policies, all privileges revoked from
-- anon/authenticated. Only the service role (used server-side by the
-- console) can read or write it.
--
-- Safe to run more than once.

CREATE TABLE IF NOT EXISTS public.admin_console_auth (
  id                    smallint    PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  email                 text        NOT NULL CHECK (char_length(email) BETWEEN 3 AND 320),
  password_hash         text        NOT NULL CHECK (password_hash LIKE '$2%'),
  totp_secret           text        NOT NULL CHECK (totp_secret LIKE 'v1.%'),
  recovery_code_hashes  text[]      NOT NULL DEFAULT '{}',
  failed_attempts       integer     NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  locked_until          timestamptz,
  -- Last accepted TOTP time step; codes at or before it are refused (replay guard).
  totp_last_step        bigint,
  -- Last password-reset email; throttles the "email me a link" button.
  reset_sent_at         timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.admin_console_auth_touch()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS admin_console_auth_touch ON public.admin_console_auth;
CREATE TRIGGER admin_console_auth_touch BEFORE UPDATE ON public.admin_console_auth
  FOR EACH ROW EXECUTE FUNCTION public.admin_console_auth_touch();

ALTER TABLE public.admin_console_auth ENABLE ROW LEVEL SECURITY;
-- No policies on purpose. service_role bypasses RLS; nobody else gets access.
REVOKE ALL ON public.admin_console_auth FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_console_auth_touch() FROM PUBLIC, anon, authenticated;
