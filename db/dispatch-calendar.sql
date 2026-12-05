CREATE SCHEMA IF NOT EXISTS fox_calendar;
REVOKE ALL ON SCHEMA fox_calendar FROM PUBLIC;

CREATE TABLE IF NOT EXISTS fox_calendar.connection (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  owner_id text,
  state_hash text,
  verifier text,
  state_until timestamptz,
  google_subject text,
  refresh_token text,
  calendar_id text,
  last_sync timestamptz,
  issue text
);

CREATE TABLE IF NOT EXISTS fox_calendar.events (
  job_id text PRIMARY KEY,
  fingerprint text NOT NULL,
  event_id text,
  generation integer NOT NULL DEFAULT 0
);

INSERT INTO fox_calendar.connection(singleton) VALUES (true) ON CONFLICT DO NOTHING;
