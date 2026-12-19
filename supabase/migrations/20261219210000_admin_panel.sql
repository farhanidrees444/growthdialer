-- GrowthDialer Admin v2: founder control panel storage.
--
-- Knowledge base (folders + markdown docs), reminders, monthly expenses, and
-- lead-inbox fields on marketing_leads. Every table is internal: RLS on with
-- NO policies, all privileges revoked from anon/authenticated. Only the
-- service role (used by /admin after the platform-admin check) reads/writes.
--
-- Safe to run more than once.

-- ─── Knowledge base ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.admin_kb_folders (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text        NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  slug        text        NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  position    integer     NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_kb_docs (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  folder_id   uuid        REFERENCES public.admin_kb_folders(id) ON DELETE SET NULL,
  title       text        NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  slug        text        NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{0,119}$'),
  body_md     text        NOT NULL DEFAULT '' CHECK (char_length(body_md) <= 200000),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_kb_docs_folder_idx ON public.admin_kb_docs (folder_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS admin_kb_docs_updated_idx ON public.admin_kb_docs (updated_at DESC);

-- ─── Reminders ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.admin_reminders (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  title          text        NOT NULL CHECK (char_length(title) BETWEEN 1 AND 300),
  due_at         timestamptz NOT NULL,
  snoozed_until  timestamptz,
  done_at        timestamptz,
  link           text        CHECK (link IS NULL OR char_length(link) <= 2000),
  notes          text        CHECK (notes IS NULL OR char_length(notes) <= 5000),
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_reminders_open_idx
  ON public.admin_reminders (due_at)
  WHERE done_at IS NULL;

-- ─── Expenses (one row per cost line per month) ───────────────────────
CREATE TABLE IF NOT EXISTS public.admin_expenses (
  id          uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
  month       date          NOT NULL CHECK (extract(day FROM month) = 1),
  label       text          NOT NULL CHECK (char_length(label) BETWEEN 1 AND 120),
  amount_usd  numeric(12,2) NOT NULL CHECK (amount_usd >= 0),
  created_at  timestamptz   NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_expenses_month_idx ON public.admin_expenses (month DESC);

-- ─── updated_at triggers ───────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS admin_kb_folders_touch ON public.admin_kb_folders;
CREATE TRIGGER admin_kb_folders_touch BEFORE UPDATE ON public.admin_kb_folders
  FOR EACH ROW EXECUTE FUNCTION public.admin_touch_updated_at();

DROP TRIGGER IF EXISTS admin_kb_docs_touch ON public.admin_kb_docs;
CREATE TRIGGER admin_kb_docs_touch BEFORE UPDATE ON public.admin_kb_docs
  FOR EACH ROW EXECUTE FUNCTION public.admin_touch_updated_at();

DROP TRIGGER IF EXISTS admin_reminders_touch ON public.admin_reminders;
CREATE TRIGGER admin_reminders_touch BEFORE UPDATE ON public.admin_reminders
  FOR EACH ROW EXECUTE FUNCTION public.admin_touch_updated_at();

-- ─── Lock down: service role only ──────────────────────────────────────
ALTER TABLE public.admin_kb_folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_kb_docs    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_reminders  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_expenses   ENABLE ROW LEVEL SECURITY;
-- No policies on purpose. service_role bypasses RLS; nobody else gets access.
REVOKE ALL ON public.admin_kb_folders FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.admin_kb_docs    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.admin_reminders  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.admin_expenses   FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_touch_updated_at() FROM PUBLIC, anon, authenticated;

-- ─── Website leads inbox fields ────────────────────────────────────────
-- marketing_leads (20261219200100) already has `status`; add notes and the
-- won/lost outcomes the inbox uses. Legacy values stay valid.
ALTER TABLE IF EXISTS public.marketing_leads ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'new';
ALTER TABLE IF EXISTS public.marketing_leads ADD COLUMN IF NOT EXISTS notes text;
ALTER TABLE IF EXISTS public.marketing_leads ADD COLUMN IF NOT EXISTS status_updated_at timestamptz;

DO $$
BEGIN
  IF to_regclass('public.marketing_leads') IS NOT NULL THEN
    ALTER TABLE public.marketing_leads DROP CONSTRAINT IF EXISTS marketing_leads_status_check;
    ALTER TABLE public.marketing_leads ADD CONSTRAINT marketing_leads_status_check
      CHECK (status IN ('new', 'contacted', 'qualified', 'won', 'lost', 'closed', 'spam'));
    ALTER TABLE public.marketing_leads DROP CONSTRAINT IF EXISTS marketing_leads_notes_len;
    ALTER TABLE public.marketing_leads ADD CONSTRAINT marketing_leads_notes_len
      CHECK (notes IS NULL OR char_length(notes) <= 10000);
  END IF;
END;
$$;
