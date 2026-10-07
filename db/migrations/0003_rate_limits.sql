-- Failed-login and phone-lookup attempts, counted per (bucket, hashed key) inside a time window.
CREATE TABLE rate_limit_events (
  id         bigserial PRIMARY KEY,
  bucket     text NOT NULL,
  key_hash   text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX rate_limit_events_lookup_idx ON rate_limit_events (bucket, key_hash, created_at);
