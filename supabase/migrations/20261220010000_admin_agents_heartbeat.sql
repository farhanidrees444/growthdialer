-- Founder Console AI Team heartbeat: call the console's tick endpoint every
-- 5 minutes from the database scheduler. The endpoint takes no input, returns
-- nothing private and runs the agents at most once per 4 minutes.
-- Safe to run more than once.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'gd-console-tick';

SELECT cron.schedule(
  'gd-console-tick',
  '*/5 * * * *',
  $$SELECT net.http_get(url := 'https://admin.growthdialer.com/api/agents/tick', timeout_milliseconds := 60000)$$
);
