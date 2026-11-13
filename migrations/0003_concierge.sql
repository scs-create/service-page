-- SCS Concierge (worker/concierge.ts): the month's spend and request count only. Nothing a visitor types is stored.
CREATE TABLE concierge_usage (
  month TEXT PRIMARY KEY,              -- YYYY-MM (UTC)
  cost_microusd INTEGER NOT NULL,      -- millionths of a US dollar
  requests INTEGER NOT NULL
);
