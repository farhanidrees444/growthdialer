-- Recording consent mode (per user, alongside recording_mode in user_settings).
--   off                         — current behaviour (no notice, record per recording_mode)
--   announce                    — speak a short "may be recorded" notice to the prospect, then record
--   no_record_all_party_states  — don't auto-record when the remote party's area code maps to an
--                                 all-party-consent state (list lives in lib/compliance/dial-rules.ts)
-- App code defaults to 'off' when this column is missing, so deploying code before
-- running this migration is safe.
ALTER TABLE public.user_settings
  ADD COLUMN IF NOT EXISTS recording_consent_mode TEXT NOT NULL DEFAULT 'off';

ALTER TABLE public.user_settings
  DROP CONSTRAINT IF EXISTS user_settings_recording_consent_mode_check;
ALTER TABLE public.user_settings
  ADD CONSTRAINT user_settings_recording_consent_mode_check
  CHECK (recording_consent_mode IN ('off', 'announce', 'no_record_all_party_states'));
