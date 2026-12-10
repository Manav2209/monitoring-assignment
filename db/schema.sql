-- SLA monitoring dashboard schema (Neon Postgres 15+).
-- Safe to run more than once.

create table if not exists datasets (
  id uuid primary key default gen_random_uuid(),
  filename text not null,
  file_sha256 text not null unique,
  uploaded_at timestamptz not null default now(),
  range_start timestamptz not null,
  range_end timestamptz not null,
  raw_rows integer not null,
  clean_rows integer not null,
  duplicates_removed integer not null,
  rejected_rows integer not null default 0,
  invalid_rows integer not null,
  missing_latency integer not null,
  negative_latency integer not null,
  normalized_timestamps integer not null,
  normalized_units integer not null,
  services jsonb not null,
  constraint datasets_row_accounting
    check (raw_rows = clean_rows + duplicates_removed + rejected_rows)
);

create table if not exists checks (
  id bigserial primary key,
  dataset_id uuid not null references datasets(id) on delete cascade,
  service_id text not null,
  service_name text not null,
  checked_at timestamptz not null,
  status_code integer not null,
  latency_ms double precision,
  agent text,
  region text,
  is_failure boolean not null,
  is_valid boolean not null,
  flags text[] not null default '{}',
  constraint checks_one_per_point unique (dataset_id, service_id, checked_at)
);

create index if not exists checks_dataset_time_idx
  on checks (dataset_id, checked_at);

create index if not exists checks_dataset_service_time_idx
  on checks (dataset_id, service_id, checked_at);

create index if not exists checks_dataset_failure_idx
  on checks (dataset_id, is_failure)
  where is_valid;

-- Fixed-window rate limiting for the public upload endpoint. Stored in Postgres
-- because Lambda execution environments are stateless and short-lived.
create table if not exists rate_limits (
  bucket_key text not null,
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (bucket_key, window_start)
);

create index if not exists rate_limits_window_idx
  on rate_limits (window_start);
