# SLA Lens — SLA monitoring dashboard

Upload messy multi-agent health-check CSVs, clean them in a stateless serverless
function, persist the check points, and inspect SLA availability, incidents,
latency and data quality.

| Piece | URL |
| --- | --- |
| Dashboard / upload UI | **https://sla.manv.blog** |
| Upload function (AWS Lambda) | `https://i45kb2rapbbkd5yjvdkrrhtf4q0ybxgx.lambda-url.ap-south-1.on.aws/` |
| Database | Neon Postgres (private) |
| Repository | https://github.com/Manav2209/monitoring-assignment |

**Last verified live:** 2026-12-10 — the dashboard rendered from live Neon data,
a CSV was uploaded from the browser on the production domain and stored through
the Lambda (`201`), and rate limiting plus security headers were verified. If
the free-tier deployment ever goes away, follow [Deploy](#deploy).

---

## Architecture

```mermaid
flowchart LR
  B[Browser] -->|POST text/csv + X-Filename| L[AWS Lambda<br/>Function URL]
  L -->|parse · validate · clean · dedupe| L
  L -->|one transaction| P[(Neon Postgres)]
  B -->|HTTPS| V[Next.js on Vercel]
  V -->|read-only SQL| P
```

- **Upload UI + dashboard:** Next.js 15 (App Router, server components) on
  Vercel. The upload page posts the raw CSV **directly to the Lambda Function
  URL**; the dashboard queries Postgres in server components.
- **Processing:** a standalone **AWS Lambda** (`nodejs22.x`, native handler —
  no Express, no container). Stateless: the request body is the only input, and
  the only output is a database transaction.
- **Storage:** **Neon Postgres**. SQL fits date-range filtering and percentiles;
  Neon auto-resumes after idle suspend, which keeps the live URL usable.

Why not the others: Cloudflare Workers (10 ms CPU limit on the free plan),
Supabase (free projects pause after a week), Firestore (20k writes/day), a
Next.js-only API route (avoidable ambiguity about "real serverless function"),
Express on Lambda (an unneeded adapter for one endpoint).

---

## Data findings

The five provided CSVs are independent upload scenarios (9, 12, 14, 21 and 30
days). Each should contain one check per service every 15 minutes for five
services.

| File | Range (UTC) | Raw rows | Clean check points | Duplicates | Failures | Availability |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `monitoring_checks_9d_seed101.csv` | 2025-05-08 → 05-16 | 4,672 | 4,320 | 352 | 41 | 99.051% |
| `monitoring_checks_12d_seed505.csv` | 2025-04-10 → 04-21 | 6,230 | 5,760 | 470 | 77 | 98.663% |
| `monitoring_checks_14d_seed202.csv` | 2025-05-19 → 06-01 | 7,269 | 6,720 | 549 | 105 | 98.438% |
| `monitoring_checks_21d_seed303.csv` | 2025-04-03 → 04-23 | 10,904 | 10,080 | 824 | 124 | 98.770% |
| `monitoring_checks_30d_seed404.csv` | 2025-04-06 → 05-05 | 15,577 | 14,400 | 1,177 | 182 | 98.736% |

The invariant that proves the cleaning: **`clean check points = days × 96 × 5
services`**. After cleaning, every file is complete — no gaps, no off-grid
timestamps.

`docs/dataset_incident_log.json` is the assignment's hint. It was used only to
cross-check detected incidents — never as input, never hardcoded.

1. **Shuffled row order** — nothing assumes ordering; output is sorted on read.
2. **~8.2% duplicate check points.** Every `agent-2` row is a shadow report of
   an `agent-1` row at the same `(service_id, timestamp)` with a slightly
   different latency (median 7–9 ms); plus rare exact same-agent duplicates.
   Raw rows exceed the grid by 352 / 470 / 549 / 824 / 1,177.
3. **One conflicting duplicate** (14-day file): the same point is `999` from
   agent-1 and `200` from agent-2. Preferring a valid status keeps the `200`
   and preserves the 96/day grid.
4. **Mixed timestamp encodings:** ISO-8601 `Z`, epoch seconds (~1.5%) and
   ISO-8601 `+05:30` offsets (~0.7%). All normalised to UTC; a naive parser
   shifts or drops ~2% of checks.
5. **Mixed latency units:** ~20% of rows in seconds, ~80% in ms. Converted to
   `latency_ms`; skipping this makes percentiles wrong by 1000×.
6. **Missing latency** (~1.2%): the row is kept for availability; `latency_ms`
   is `NULL` and excluded from latency percentiles.
7. **Negative latency:** exactly one row per file (−223 to −342 ms), always
   status `200` — a sentinel/error. Nulled and flagged.
8. **Invalid status `999`:** exactly one row per file. Stored with
   `is_valid = false` and excluded from availability, not counted as downtime.
9. **Incidents are bursts, not single checks:** `500/502/503` failures cluster
   in outage windows (with latency spikes to ~3 s), mixed with isolated
   background failures. The provided incident windows are approximate, so
   detection is data-driven.
10. **No hardcodable date range** — every file starts and ends differently; the
    range is derived per upload.
11. **Region is constant** (`ap-south-1`) and `service_id ↔ service_name` is 1:1;
    stored, but not treated as a comparison axis.

---

## Cleaning rules (implemented in `functions/upload/src/clean.ts`)

| Rule | Handling |
| --- | --- |
| Duplicate `(service_id, checked_at)` | Keep one reading: valid status → non-null latency → agent-1 → first in file order |
| Timestamps | ISO `Z`, ISO offsets, epoch seconds/ms → UTC; missing zone treated as UTC |
| Latency units | `ms`, `s`, `sec`, `second(s)` → milliseconds |
| Blank / non-numeric latency | `NULL` + `missing_latency` / `invalid_latency` flag |
| Negative latency | `NULL` + `negative_latency` flag |
| Status outside 100–599 (`999`) | `is_valid = false` + flag; not counted as downtime |
| 2xx vs everything else | `2xx` success; `3xx/4xx/5xx` failure |
| Unusable row (no service id/name, bad timestamp) | Dropped and counted as `rejected_rows` |
| Service id mapped to two names | Whole upload rejected (`SERVICE_NAME_CONFLICT`) |
| Missing required headers | Whole upload rejected (`MISSING_COLUMNS`) |
| Re-upload of the same file | SHA-256 match returns the existing dataset (idempotent) |

**Availability** = valid successful checks ÷ valid checks. Coverage validates
the expected 15-minute grid and is surfaced on the dashboard.

**Incidents** = failing checks for one service, clustered when the gap between
consecutive failures is at most 30 minutes (one missed slot). A cluster must
contain **at least two failed checks**; isolated single failures stay in the
failed-check count and are visible in the logs. Duration is first failure →
last failure + 15 minutes; observed downtime is failed checks × 15 minutes.

**Credit tiers** are illustrative and derived from window availability:
≥ 99.9% → 0%, ≥ 99.0% → 10%, ≥ 95.0% → 25%, < 95.0% → 100%.

---

## Dashboard

One page per dataset. Collapsible stats: KPI cards (availability vs 99.9%,
failed checks + downtime, incidents, p50/p95/p99 latency, invalid readings,
projected credit tier), per-service table worst-first, daily availability trend
and heatmap, status-code breakdown, incident list, and a data-quality panel
showing exactly what the upload function found and did.

Logs below filter by a **single UTC day** or an inclusive **date range**, plus
service, result and agent. Pagination is client-side (`/api/checks` + URL
params), so page changes don't re-render the stats.

Performance notes: one SQL round trip per view (JSON aggregation instead of
eight queries), short in-process caches for immutable dataset data, prefetched
day/range tabs, ~103 kB of client JS with no chart library.

---

## Assumptions

- **Availability = 2xx ÷ valid checks**; `999` is an invalid sensor reading,
  not downtime.
- **One check point per `(service_id, timestamp)`**; `agent-2` rows are
  redundant observations, not independent checks.
- **UTC reporting**; date filters are UTC calendar days.
- **Each upload is an isolated dataset.** The landing page remembers only the
  current browser's uploads (`localStorage`); dashboard URLs are unguessable
  UUIDs, not access-controlled — the deliberate trade-off for no auth.
- **Uploads are rate-limited** (10 / 15 min per IP, 100 / 15 min global;
  `/api/checks` 300 / 15 min per IP) with keys HMAC-hashed via
  `RATE_LIMIT_SALT`, plus security headers, a CSP, 5 MB / 20k-row caps and
  page-offset caps. Those limit abuse; they do not authenticate callers.
- **20k-row upload cap:** sized for the provided datasets with headroom;
  bigger files belong in an async ingestion pipeline.
- **99.9% target and credit tiers** are taken from the brief and illustrative.
- **Free-tier only.** No auth, multi-tenancy or CI (explicitly out of scope).

---

## Local development

Prerequisites: Node.js 22, a Neon database, and (for deployment) the AWS CLI
and Vercel CLI.

```bash
cd functions/upload
npm install
# .env: DATABASE_URL=postgresql://...  ALLOWED_ORIGINS=http://localhost:3000
npm run db:migrate
npm run invoke -- tests/fixtures/monitoring_checks_9d_seed101.csv

cd ../web
npm install
# .env.local: DATABASE_URL=...  NEXT_PUBLIC_UPLOAD_URL=<function url>
npm run dev
```

Tests: `npm test` from the repository root (33 fixture tests asserting the
clean counts, the 96/day grid, dedupe behaviour, normalisation and upload
validation).

---

## Deploy

1. **Neon:** create a project, then
   `DATABASE_URL="postgresql://..." npm run db:migrate`.
2. **Lambda:** `cd functions/upload`; put `DATABASE_URL` and `ALLOWED_ORIGINS`
   in `.env`; run `npm run deploy`. The AWS CLI script builds a single-file
   bundle, creates the IAM role, creates/updates the function, enables a public
   Function URL and prints it (`nodejs22.x`, 512 MB, 60 s).
3. **Vercel:** import the repo with root directory `web/`; set `DATABASE_URL`
   and `NEXT_PUBLIC_UPLOAD_URL`; add the production origin to `ALLOWED_ORIGINS`
   and redeploy the function.

Redeploy on demand:

```bash
npm run db:migrate   # idempotent schema
npm run deploy:fn    # rebuild + update Lambda
npm run deploy:web   # Vercel production deploy
```

---

## What I would do differently with more time

- **Async ingestion** for larger files: S3 presigned upload → queue → worker →
  job progress table, instead of a single synchronous request.
- **Auth + tenant ownership**, with edge/WAF rate limits, so uploads are
  private across devices rather than only hidden from the landing-page list.
- **Partitioned `checks` by month + daily rollups** for multi-year data, with
  retention policies and read replicas.
- **A real incidents table** written at ingest time, with acknowledgement and
  alerting, instead of clustering on read.
- **Cross-agent agreement checks** — flag disagreements instead of picking one.
- **Playwright E2E and visual regression tests.**

A detailed scaling plan (capacity maths, phased architecture, what breaks
first) is in [`docs/scaling.md`](docs/scaling.md).

---

## Repository layout

```
.
├─ web/                       Next.js 15 app (Vercel)
│  ├─ app/                    upload page, dashboard, /api/checks
│  ├─ components/             upload form, shadcn/ui dashboard components
│  └─ lib/                    Neon client, SQL, filters, rate limiting
├─ functions/upload/          standalone AWS Lambda
│  ├─ src/                    clean.ts, handler.ts, store.ts
│  ├─ tests/                  Vitest fixtures (the five real CSVs)
│  └─ scripts/                migrate, local invoke, AWS CLI deploy
├─ db/schema.sql              Postgres schema
├─ docs/dataset_incident_log.json
└─ README.md
```
