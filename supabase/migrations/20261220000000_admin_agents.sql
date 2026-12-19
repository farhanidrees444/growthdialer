-- Founder Console: AI Team storage (agent runs, findings, decision threads).
--
-- The agents (Mark, Paul, Jake, Ava, Finn) only READ product data and WRITE
-- suggestions here. Nothing is sent to customers; approving a finding only
-- records the founder's decision.
--
-- Internal tables: RLS on with NO policies and every privilege revoked from
-- anon/authenticated. Only the service role (the console, server-side) reads
-- and writes them. Safe to run more than once.

-- ─── Runs ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.admin_agent_runs (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  agent           text        NOT NULL CHECK (agent IN ('mark', 'paul', 'jake', 'ava', 'finn')),
  trigger         text        NOT NULL DEFAULT 'manual' CHECK (trigger IN ('manual', 'cron')),
  started_at      timestamptz NOT NULL DEFAULT now(),
  finished_at     timestamptz,
  status          text        NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'ok', 'error')),
  findings_count  integer     NOT NULL DEFAULT 0 CHECK (findings_count >= 0),
  error           text        CHECK (error IS NULL OR char_length(error) <= 2000)
);

CREATE INDEX IF NOT EXISTS admin_agent_runs_agent_idx ON public.admin_agent_runs (agent, started_at DESC);
CREATE INDEX IF NOT EXISTS admin_agent_runs_started_idx ON public.admin_agent_runs (started_at DESC);

-- ─── Findings (suggestions waiting for the founder) ───────────────────
CREATE TABLE IF NOT EXISTS public.admin_agent_findings (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  agent          text        NOT NULL CHECK (agent IN ('mark', 'paul', 'jake', 'ava', 'finn')),
  kind           text        NOT NULL CHECK (char_length(kind) BETWEEN 1 AND 80),
  category       text        NOT NULL DEFAULT 'day' CHECK (category IN ('customers', 'money', 'tech', 'marketing', 'day')),
  title          text        NOT NULL CHECK (char_length(title) BETWEEN 1 AND 300),
  details_md     text        NOT NULL DEFAULT '' CHECK (char_length(details_md) <= 20000),
  -- Message draft for the founder to send himself (never sent automatically).
  draft_md       text        CHECK (draft_md IS NULL OR char_length(draft_md) <= 10000),
  -- 'rules' or 'llm' (only with AGENT_LLM_ENABLED=true).
  draft_by       text        CHECK (draft_by IS NULL OR draft_by IN ('rules', 'llm')),
  proposal       text        CHECK (proposal IS NULL OR char_length(proposal) <= 500),
  evidence       jsonb       NOT NULL DEFAULT '{}'::jsonb,
  confidence     smallint    NOT NULL DEFAULT 50 CHECK (confidence BETWEEN 0 AND 100),
  needs_you      boolean     NOT NULL DEFAULT true,
  -- Customer id, lead id or console link the finding is about.
  subject_ref    text        CHECK (subject_ref IS NULL OR char_length(subject_ref) <= 500),
  status         text        NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'approved', 'rejected', 'snoozed', 'done')),
  snoozed_until  timestamptz,
  dedupe_key     text        NOT NULL UNIQUE CHECK (char_length(dedupe_key) BETWEEN 1 AND 300),
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  decided_at     timestamptz
);

CREATE INDEX IF NOT EXISTS admin_agent_findings_open_idx
  ON public.admin_agent_findings (status, updated_at DESC)
  WHERE status IN ('new', 'snoozed', 'approved');
CREATE INDEX IF NOT EXISTS admin_agent_findings_agent_idx ON public.admin_agent_findings (agent, status);

-- ─── Threads (founder notes, decisions, agent replies) ────────────────
CREATE TABLE IF NOT EXISTS public.admin_agent_messages (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  finding_id  uuid        NOT NULL REFERENCES public.admin_agent_findings(id) ON DELETE CASCADE,
  author      text        NOT NULL CHECK (author IN ('founder', 'agent')),
  body        text        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 10000),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_agent_messages_finding_idx ON public.admin_agent_messages (finding_id, created_at);

-- ─── Lock down ─────────────────────────────────────────────────────────
ALTER TABLE public.admin_agent_runs     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_agent_findings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_agent_messages ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.admin_agent_runs     FROM anon, authenticated;
REVOKE ALL ON public.admin_agent_findings FROM anon, authenticated;
REVOKE ALL ON public.admin_agent_messages FROM anon, authenticated;

GRANT ALL ON public.admin_agent_runs     TO service_role;
GRANT ALL ON public.admin_agent_findings TO service_role;
GRANT ALL ON public.admin_agent_messages TO service_role;
