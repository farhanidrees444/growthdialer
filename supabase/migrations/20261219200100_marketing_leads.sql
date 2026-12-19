-- Contact-sales / demo requests submitted from the public marketing site.
-- Written only server-side by /api/contact with the service role.
-- RLS is on with NO policies: anon and authenticated users cannot read or write.

CREATE TABLE IF NOT EXISTS public.marketing_leads (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at    timestamptz NOT NULL DEFAULT now(),
  name          text        NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
  email         text        NOT NULL CHECK (char_length(email) BETWEEN 3 AND 320),
  company       text        NOT NULL CHECK (char_length(company) BETWEEN 1 AND 200),
  team_size     text        CHECK (team_size IS NULL OR char_length(team_size) <= 40),
  message       text        NOT NULL CHECK (char_length(message) <= 5000),
  intent        text        NOT NULL DEFAULT 'sales' CHECK (char_length(intent) <= 40),
  page_url      text        CHECK (page_url IS NULL OR char_length(page_url) <= 2000),
  referrer      text        CHECK (referrer IS NULL OR char_length(referrer) <= 2000),
  utm_source    text        CHECK (utm_source IS NULL OR char_length(utm_source) <= 200),
  utm_medium    text        CHECK (utm_medium IS NULL OR char_length(utm_medium) <= 200),
  utm_campaign  text        CHECK (utm_campaign IS NULL OR char_length(utm_campaign) <= 200),
  utm_term      text        CHECK (utm_term IS NULL OR char_length(utm_term) <= 200),
  utm_content   text        CHECK (utm_content IS NULL OR char_length(utm_content) <= 200),
  user_agent    text        CHECK (user_agent IS NULL OR char_length(user_agent) <= 500),
  ip_address    text        CHECK (ip_address IS NULL OR char_length(ip_address) <= 64),
  notified_at   timestamptz,
  status        text        NOT NULL DEFAULT 'new'
                            CHECK (status IN ('new', 'contacted', 'qualified', 'closed', 'spam'))
);

CREATE INDEX IF NOT EXISTS marketing_leads_created_at_idx ON public.marketing_leads (created_at DESC);
CREATE INDEX IF NOT EXISTS marketing_leads_email_idx ON public.marketing_leads (lower(email));

ALTER TABLE public.marketing_leads ENABLE ROW LEVEL SECURITY;
-- No policies on purpose. service_role bypasses RLS; nobody else gets access.
REVOKE ALL ON public.marketing_leads FROM PUBLIC, anon, authenticated;
