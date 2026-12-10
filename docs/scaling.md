# Scaling SLA Lens

How the current architecture behaves under load, where it breaks first, and the
concrete steps to take it from a weekend demo to a production service.

---

## Current architecture (recap)

```mermaid
flowchart LR
  B[Browser] -->|POST text/csv| L[AWS Lambda<br/>Function URL]
  L -->|one transaction| P[(Neon Postgres)]
  B -->|HTTPS| V[Next.js on Vercel]
  V -->|read-only SQL| P
```

- Uploads are synchronous: one Lambda invocation parses, cleans and inserts up
  to 20k rows in a single transaction.
- The dashboard is read-heavy: aggregates + one log page per view, one SQL round
  trip, immutable per-dataset data.
- Everything is stateless; Postgres is the only shared state.

---

## Capacity maths (today)

| Unit | Rows | Postgres size (rows + indexes) |
| --- | ---: | ---: |
| One 30-day dataset, 5 services | 14,400 | ~4 MB |
| One service for a year | 35,040 | ~10 MB |
| All 5 services for a year | 175,200 | ~50 MB |
| 100 tenants × 5 services × 1 year | 17.5M | ~5 GB |

- Neon free tier (0.5 GB, auto-suspend) fits roughly **100–300 datasets**.
- A year of data for all 5 services is ~175k rows: dashboard queries with the
  `(dataset_id, checked_at)` index stay in the tens of milliseconds.
- Dashboard traffic is tiny (1 aggregate + 1 page query per view). A team of 50
  on-call engineers refreshing occasionally is well under 1 QPS.
- **Uploads are the expensive path**: parse + clean + insert per request, CPU-
  and I/O-bound, currently capped at 5 MB / 20k rows / 60 s.

**Conclusion:** the design comfortably serves a small team and hundreds of
datasets. It is not sized for many tenants, large files, or years of retention —
and the first wall is the synchronous upload, not the reads.

---

## Where it breaks first (in order)

1. **Synchronous upload ceiling** — 5 MB / 20k rows / 60 s. Larger or longer
   files simply cannot go through this path.
2. **Single Postgres, no HA** — one Neon project, free-tier storage/compute,
   auto-suspend latency, no PITR on the free plan.
3. **No auth / tenancy** — the moment there is more than one user, every query
   and every row needs an owner; today the server has no concept of one.
4. **Percentile queries over long windows** — `percentile_cont` scans the whole
   scoped dataset. Fine at 175k rows/year, slow at tens of millions.
5. **Rate limiting is app-level** — per-IP + global buckets in Postgres protect
   the demo, but a distributed flood hits the global bucket, and there is no
   edge/WAF layer.
6. **No observability/ops** — CloudWatch logs only: no alarms, metrics, SLOs,
   or error tracking.

---

## Phase 1 — first 100 users (≈ 3–5 days of work)

Goal: many real users, files up to a few hundred MB, one shared database.

### Async upload pipeline

```mermaid
flowchart LR
  B[Browser] -->|1. presigned PUT| S3[(S3)]
  B -->|2. register file| L1[Lambda: create job]
  L1 -->|enqueue| Q[SQS / async invoke]
  Q -->|3. consume| W[Lambda worker<br/>parse · clean · insert]
  W -->|progress| J[(jobs + checks in Postgres)]
  W -->|4. complete| J
  B -->|poll status| L2[Lambda/API: job status]
```

- **Presigned S3 upload:** the browser uploads directly to S3 — no Lambda body
  limit, no 60 s timeout, resumable with multipart.
- **Job table:** `datasets.status = pending | processing | ready | failed`,
  with row counts and error details; the upload page polls it and shows
  progress instead of a spinner.
- **Worker:** a Lambda (or container) invoked by SQS reads from S3 in a
  stream, cleans in chunks, and inserts in batches. Same `clean.ts` code, no
  behaviour change.
- **Keep the synchronous path** for small files (< 1 MB) — it is instant and
  simple; the async path is only for large ones.
- **Idempotency** carries over: S3 key = SHA-256; the worker short-circuits on
  an existing hash.

### Auth + ownership

- Auth.js or Clerk for sessions (the brief excluded auth; production needs it).
- `datasets.tenant_id`, `users`; every query scoped by tenant. Postgres RLS as
  a second line of defence.
- Upload history moves from `localStorage` to the database (per-user).

### Database

- Move off the free plan: Neon scale (autoscaling compute, PITR) or RDS/Aurora.
- Keep the pooled connection string for serverless reads.

### Cost at this tier

Lambda ~$0.20 per million requests + compute; Neon scale ~$19/mo; S3 pennies.
Roughly **$25–50/month** for the first hundred users.

---

## Phase 2 — thousands of users / years of data (≈ 2–4 weeks)

### Data model

- **Partition `checks` by month** (Postgres declarative partitioning on
  `checked_at`). Queries with a date filter prune partitions automatically;
  retention becomes `DROP PARTITION`.
- **Daily rollups:** a `daily_stats` table (`tenant, service, day, checks,
  failures, p50, p95, p99`) written by the worker at the end of each dataset.
  The dashboard's availability/trend/heatmap read rollups; raw rows are only
  needed for the logs view.
- **BRIN index** on `checked_at` alongside the existing btree.

### Reads

- **Read replica** (Neon read replica or Aurora reader) for dashboard queries.
- **Cache:** stats per `(tenant, dataset, filter)` in Redis (Upstash) — data is
  immutable per dataset, so the cache is safe to hold indefinitely. Replace the
  in-process caches, which stop working once instances multiply.
- Move rate limiting to **Redis sliding windows** (Upstash) — atomic across
  every instance, no Postgres writes on the hot path.

### Abuse protection

- **Edge rate limiting / WAF** (Cloudflare or Vercel WAF) in front of both the
  upload and read APIs; app-level buckets become per-tenant quotas.
- Signed upload URLs expire in minutes and are tenant-scoped.

### Reliability

- Multi-AZ Postgres, automated failover, PITR.
- DLQ + retry policy for the ingestion queue; poison-pill isolation.
- CloudWatch alarms: 5xx rate, 429 rate, queue depth, worker duration, DB
  latency. Sentry for the app.

---

## Phase 3 — production / many regions (ongoing)

- **Region strategy:** pin each tenant to a region (tenant → DB cluster); the
  app is already serverless, so it runs anywhere. Avoid cross-region DB writes.
- **Data lifecycle:** retention per tenant, hard-delete on request, export.
- **Compliance:** audit log for uploads/deletes, encryption keys per tenant if
  required.
- **SLOs:** e.g. 99.9% dashboard availability, p95 upload-to-ready < 60 s for
  20k rows; publish status.
- **Cost controls:** per-tenant storage quotas, rollup-only retention for old
  raw data, Lambda power tuning.

If telemetry volume ever reaches hundreds of millions of rows per tenant, move
the raw check series to a columnar store (ClickHouse/TimescaleDB) and keep the
rollups in Postgres — the dashboard only needs rollups + a raw logs window.

---

## What we would *not* change

- **The cleaning pipeline** (`clean.ts`) — pure functions, tested against the
  real fixtures; the worker reuses it as-is.
- **The data grain** — one check point per `(service, timestamp)`, dedupe by
  SHA-256, invalid readings stored but excluded from availability.
- **The dashboard UX** — server-rendered stats, client-side pagination, URL
  filters; only the data sources behind them change.
- **The stateless-function principle** — every new piece (worker, status API)
  stays stateless with Postgres/S3 as the only shared state.

---

## Summary

| Stage | Users | Key change |
| --- | --- | --- |
| Today (demo) | a few | free tiers, sync upload, one shared DB |
| Phase 1 | ~100 | async S3 ingestion, auth + tenancy, paid DB |
| Phase 2 | ~1,000+ | partitioning + rollups, replicas, Redis, WAF, alarms |
| Phase 3 | production | multi-region, SLOs, lifecycle, columnar option |

The pipeline, the rules and the UX carry over; everything that changes sits
behind the upload endpoint and the SQL layer.
