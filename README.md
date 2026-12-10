# SLA Lens — SLA monitoring dashboard

Upload messy multi-agent health-check CSVs, clean them in a stateless serverless
function, persist the check points, and inspect SLA availability, incidents,
latency and data quality in one dashboard.

**Live URLs** *(update after deployment)*

| Piece | URL |
| --- | --- |
| Dashboard / upload UI | **https://sla.manv.blog** |
| Upload function (AWS Lambda) | `https://i45kb2rapbbkd5yjvdkrrhtf4q0ybxgx.lambda-url.ap-south-1.on.aws/` |
| Database | Neon Postgres (private; no public dashboard URL) |

**Repository:** https://github.com/Manav2209/monitoring-assignment

**Last verified live:** 2026-12-10 — the dashboard at **https://sla.manv.blog**
rendered from live Neon data; a CSV was uploaded from the browser on that domain,
stored through the Lambda (`201`) and opened on the new dashboard. The Function
URL also answered `GET`, `OPTIONS` (CORS for `https://sla.manv.blog`) and `POST`,
and the upload rate limit returned `429` after 10 requests. If the free-tier
deployment ever goes away, follow [Deploy](#deploy) — it takes about five
minutes.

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

- **Upload UI + dashboard:** Next.js 15 (App Router, React Server Components) on
  Vercel. The upload page posts the raw CSV **directly to the Lambda Function
  URL**; the dashboard queries Postgres in server components.
- **Processing:** a standalone **AWS Lambda** function (`nodejs22.x`, native
  handler — no Express, no container). It has no local state: the request body
  is the only input, and the only output is a database transaction.
- **Storage:** **Neon Postgres**. SQL is the right tool for date-range filtering,
  percentiles, and grouped availability. Neon auto-resumes after idle suspend,
  which keeps the live URL usable without manual intervention.

### Why not the alternatives?

- **Cloudflare Workers + D1** — the free plan has a 10 ms CPU limit per
  invocation; parsing a 15k-row CSV is comfortably over that.
- **Supabase** — free projects pause after a week of inactivity; that is a live
  URL that stops working between review and demo.
- **Firestore** — 20k writes/day free quota; the 30-day fixture alone is 14.4k
  rows.
- **A Next.js API route only** — technically serverless, but a dedicated Lambda
  is unambiguous about satisfying the "real serverless function" requirement.
- **Express on Lambda** — `serverless-http` adds a dependency and cold-start
  weight for a single `POST` endpoint. The native handler is smaller and easier
  to defend.

---

## Data findings

The five provided CSVs are independent upload scenarios (9, 12, 14, 21 and 30
days). Each is supposed to contain one check per service every 15 minutes for
five services.

| File | Range (UTC) | Raw rows | Clean check points | Duplicates removed | Failures | Availability |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `monitoring_checks_9d_seed101.csv` | 2025-05-08 → 05-16 | 4,672 | 4,320 | 352 | 41 | 99.051% |
| `monitoring_checks_12d_seed505.csv` | 2025-04-10 → 04-21 | 6,230 | 5,760 | 470 | 77 | 98.663% |
| `monitoring_checks_14d_seed202.csv` | 2025-05-19 → 06-01 | 7,269 | 6,720 | 549 | 105 | 98.438% |
| `monitoring_checks_21d_seed303.csv` | 2025-04-03 → 04-23 | 10,904 | 10,080 | 824 | 124 | 98.770% |
| `monitoring_checks_30d_seed404.csv` | 2025-04-06 → 05-05 | 15,577 | 14,400 | 1,177 | 182 | 98.736% |

The invariant that proves the cleaning is correct:
**`clean check points = days × 96 checks × 5 services`**.

`docs/dataset_incident_log.json` is the assignment's incident hint. It was used
only to cross-check detected incidents — never as application input and never
hardcoded.

### Issues found and how they are handled

1. **Shuffled row order.** Rows are not chronological. Nothing in the pipeline
   assumes ordering; output is sorted by `checked_at`.
2. **Duplicate check points (~8.2% of rows).** Every `agent-2` row is a shadow
   report of an `agent-1` row at the same `(service_id, timestamp)` with a
   slightly different latency (median difference 7–9 ms, max 99 ms). There are
   also ~7–25 exact same-agent duplicates per file. Raw rows exceed the
   `days × 96 × 5` grid by 352 / 470 / 549 / 824 / 1,177 — exactly the duplicate
   count. The pipeline groups by `(service_id, timestamp)` and keeps one reading:
   **valid status → non-null latency → agent-1 → first in file order**.
3. **A conflicting duplicate (14-day file).** The same check point is `999`
   from agent-1 and `200` from agent-2. A naive "keep agent-1" rule would lose a
   check; preferring a valid status keeps the `200` and preserves the 96/day
   grid.
4. **Mixed timestamp encodings.** ISO-8601 with `Z` (majority), **epoch
   seconds** (~1.5%), and **ISO-8601 with a `+05:30` offset** (~0.7%). All are
   normalised to UTC. A naive parser shifts or drops ~2% of checks and breaks
   the 96/day invariant.
5. **Mixed latency units.** ~20% of rows are in seconds and ~80% in
   milliseconds. Everything is converted to `latency_ms`; skipping this makes
   percentiles wrong by 1000×.
6. **Missing latency.** 48–167 rows per file after dedupe (~1.2%). The row is
   kept for availability; `latency_ms` is `NULL` and excluded from latency
   percentiles, so blanks do not drag the average down.
7. **Negative latency.** Exactly one row per file (−223 to −342 ms), always
   status `200` — a sentinel/error. It is nulled and flagged.
8. **Invalid status code `999`.** Exactly one row per file. It is not a real
   HTTP status, so it is stored with `is_valid = false` and **excluded** from
   availability rather than counted as downtime. It remains visible in the logs
   with an `invalid status` flag.
9. **Incidents are bursts, not single checks.** `500/502/503` failures cluster
   in outage windows (with latency spikes up to ~3 s on the affected service),
   mixed with isolated background failures. The provided incident windows are
   approximate: some failures fall outside them, and some windows contain gaps.
   Incident detection is therefore data-driven; see the clustering rule below.
10. **No hardcodable date range.** Every file starts and ends on a different
    date. The range is derived from the upload and used to build the dashboard
    defaults.
11. **Consistent but unhelpful dimensions.** `region` is always `ap-south-1`
    and `service_id ↔ service_name` is 1:1. The schema stores both, but the app
    does not pretend region is a useful comparison axis.

After cleaning, every file is **complete**: exactly 96 checks per service per
UTC day, no off-grid timestamps, no gaps.

---

## Cleaning rules (implemented in `functions/upload/src/clean.ts`)

| Rule | Handling |
| --- | --- |
| Duplicate `(service_id, checked_at)` | Keep one reading: valid status → non-null latency → agent-1 → first in file order |
| Timestamps | ISO `Z`, ISO offsets, epoch seconds/milliseconds → UTC; missing zone treated as UTC |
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

**Incidents** = failing checks for one service, sorted by time, clustered when
the gap between consecutive failures is at most 30 minutes (one missed 15-minute
slot). A cluster must contain **at least two failed checks** to count as an
incident; isolated single failures remain in the failed-check count and are
visible in the logs. An incident's duration is first failure → last failure + 15
minutes. Observed downtime is failed checks × 15 minutes. The 30-minute merge
keeps an intermittent outage together while separating unrelated blips.

**Credit tiers** are illustrative and derived from window availability:
≥ 99.9% → 0%, ≥ 99.0% → 10%, ≥ 95.0% → 25%, < 95.0% → 100%. This is a
dashboard projection, not a billing statement.

---

## Dashboard

One page per dataset. The stats section is collapsible (state persisted in
`localStorage`) and contains:

1. **KPI cards** — availability vs 99.9%, failed checks and observed downtime,
   incident count and longest incident, p50/p95/p99 latency, invalid readings,
   projected credit tier.
2. **Per-service table** — availability bar, checks, failures, downtime,
   incidents, p95/p99, sorted worst-first.
3. **Daily availability heatmap** — one cell per service per UTC day.
4. **Status-code breakdown** — including the invalid `999` reading, clearly
   labelled.
5. **Incident list** — paginated 6 at a time, with start/end, duration, failed
   checks and status codes.
6. **Data-quality panel** — raw → clean rows, duplicates removed, invalid rows,
   missing/negative latency, normalised timestamps and units, rejected rows,
   grid coverage.

Below it, the **logs view** filters by a **single UTC day** or an inclusive
**date range**, plus service, result and agent. It shows timestamp, service,
status, normalised latency, agent, region and flags, with pagination. Filters
live in URL parameters, so a filtered view can be shared or bookmarked.

Design choices:

- Stats follow the **date range and service** filter. Result/agent filters apply
  to the logs only, so selecting "failed" cannot make availability look like
  100%.
- Times are UTC everywhere; date filters are UTC calendar days.
- Availability is shown to three decimal places because the 99.9% threshold is
  the whole point.
- The dashboard is dynamically rendered (`export const dynamic = "force-dynamic"`)
  so a fresh upload is never served from a stale cache. The landing page is
  static; its upload list is read from `localStorage` on the client.

### Performance

- The stats, heatmap, status counts, failure rows, agent list and current log
  page come from **one SQL statement** (JSON aggregation) instead of seven
  round trips. The database is remote, so round trips dominate page time.
- Dataset rows and dashboard responses are cached in-process. Dataset rows are
  immutable and every upload gets a new id, so a short cache (5 minutes) is
  safe; toggling back to a window you already viewed is instant.
- Filter changes use client-side navigation (`router.push` inside
  `useTransition`) rather than a full browser reload. The day/range tabs are
  prefetched and the client router cache is kept warm (`experimental.staleTimes`,
  5 minutes), so switching modes is ~80–100 ms locally after the first load.
  `loading.tsx` gives an immediate skeleton on route changes.
- The first view of a brand-new date range still costs one database round trip;
  the Apply button shows a pending state while it runs.
- **Log pagination is client-side.** The table fetches `/api/checks` and updates
  the URL with `history.replaceState`, so stats, heatmap, status counts and
  incidents are not re-rendered for a page change. Incidents paginate in client
  state (6 per page). Changing the date range or service still performs a server
  render because the stats themselves must change; that is the intended
  boundary between the two kinds of filters.
- The client bundle is ~103 kB shared JS with no chart library; the heatmap and
  bars are CSS.
- Local development is slower than production because the dev machine is far
  from the Neon region. Deployed on Vercel in the same region as the database,
  the network hop is ~10 ms rather than ~260 ms.

### Visibility and scope

- **No auth, accounts or multi-tenancy** — explicitly out of scope in the brief.
  The server stores datasets anonymously.
- The landing page's upload list is **device-local** (`localStorage`). A visitor
  sees only the datasets they uploaded from that browser; other visitors get an
  empty list.
- **Dashboard links are random UUIDs, not access-controlled.** Anyone with a
  link can view that dataset. Hiding the list is not a security boundary; true
  privacy needs server-side ownership, which is auth/tenancy work.
- The upload endpoint is public but **rate-limited**: 10 uploads per 15 minutes
  per source IP and 100 per 15 minutes globally, in a fixed window stored in
  Postgres so it survives stateless Lambda invocations. It also caps requests
  at 5 MB / 20k rows, validates the CSV, and restricts CORS to configured
  origins. Those limit abuse; they do not authenticate callers. Source IPs are
  HMAC-hashed with a salt before storage. Reserved Lambda concurrency is
  optional (`RESERVED_CONCURRENCY`) — this account's concurrency limit is too
  low to enable it, so the global bucket is the flood backstop.

### Security review (2026-12-10)

- **SQL** is fully parameterised; no request value is interpolated into query
  text. The only dynamic SQL fragments are fixed strings.
- **XSS:** React escapes filenames, service names, flags and error messages. No
  `dangerouslySetInnerHTML`; no user HTML is rendered.
- **No client secrets:** `DATABASE_URL` is server-only; the built client chunks
  were scanned and contain no Neon host/credential. Git history was scanned for
  the connection string and no secret is committed (`.env` files are ignored).
- **Headers:** `Content-Security-Policy` (self + the upload Lambda for
  `connect-src`; inline scripts/styles allowed for Next), `X-Content-Type-Options`,
  `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`;
  `X-Powered-By` disabled. Vercel adds HSTS on the custom domain. `robots.txt`
  disallows `/d/` and `/api/`.
- **Input/abuse:** 5 MB and 20k-row caps, required-column validation, CORS
  allowlist, the upload rate limit above, and a read rate limit on `/api/checks`
  (300 requests / 15 minutes per source IP).
- **Query bounds:** page offsets are capped at 10,000, so a crafted
  `?page=999999999` cannot force a huge Postgres offset.
- **Concurrent identical uploads:** a unique-violation race is caught, briefly
  retried, and returned as `reused: true` instead of a 500.
- **Dependencies:** `npm audit --omit=dev` reports **0 production
  vulnerabilities** in both packages (csv-parse upgraded to 7.0.3; a PostCSS
  override pins 8.5.34 for Next's build tooling).
- **Residual risks (documented, not fixed):** no authentication by scope;
  dashboard URLs are shareable UUIDs; a distributed flood can still hit the
  global upload bucket or the reserved-concurrency ceiling. A production
  version would add auth/ownership and edge/WAF limits.

---

## Assumptions

- **Availability = 2xx / valid checks.** A health check that returns 4xx/5xx is
  downtime; `999` is an invalid sensor reading, not downtime.
- **One check point per service per timestamp.** `agent-2` rows are redundant
  observations, not independent checks.
- **UTC reporting.** All date filters and displayed timestamps are UTC.
- **99.9% monthly target** is taken from the brief's example. The projected
  credit tiers are illustrative.
- **Each upload is an independent dataset.** Uploads are not merged, and the
  dashboard shows one dataset at a time. The landing page remembers only the
  uploads made from the current browser (`localStorage`), so visitors do not see
  each other's filenames. The server has no owner/tenant concept.
- **Dashboard URLs are unguessable, not access-controlled.** They contain a
  random UUID; anyone who has the link can view the dataset. This is the
  deliberate trade-off for not building auth or multi-tenancy.
- **Latency is request latency**, so a failed check can still have a latency;
  nulls are excluded from percentiles rather than imputed.
- **Upload rate limits:** 10 uploads / 15 minutes per source IP and 100 / 15
  minutes globally, configurable through `RATE_LIMIT_MAX`,
  `GLOBAL_RATE_LIMIT_MAX` and `RATE_LIMIT_WINDOW_SECONDS`. Blocked requests get
  `429` and `Retry-After`. Rate-limit keys are HMAC-hashed with
  `RATE_LIMIT_SALT`. Reserved Lambda concurrency is optional
  (`RESERVED_CONCURRENCY`); the account limit here is too low to enable it.
- **Read rate limits:** `/api/checks` allows 300 requests / 15 minutes per
  source IP (`READ_RATE_LIMIT_MAX`, `READ_RATE_LIMIT_WINDOW_SECONDS`).
- **20k-row upload cap:** the synchronous Lambda path is sized for the provided
  datasets with headroom; larger files belong in an async ingestion pipeline.
- **Free-tier only.** No auth, multi-tenancy or CI by design (explicitly out of
  scope).

---

## Local development

Prerequisites: Node.js 22, a Neon database, and (for deployment) the AWS CLI and
Vercel CLI.

```bash
# 1. Apply the schema
cd functions/upload
npm install
# create functions/upload/.env with:
#   DATABASE_URL=postgresql://...
#   ALLOWED_ORIGINS=http://localhost:3000
npm run db:migrate

# 2. Exercise the exact Lambda pipeline locally (writes to the database)
npm run invoke -- tests/fixtures/monitoring_checks_9d_seed101.csv
# → HTTP 201, cleanRows 4320, duplicatesRemoved 352

# 3. Run the dashboard
cd ../../web
npm install
# web/.env.local:
#   DATABASE_URL=postgresql://...
#   NEXT_PUBLIC_UPLOAD_URL=https://<function-url>
npm run dev
```

Re-running an upload returns the existing dataset (`reused: true`), because the
function hashes the file and short-circuits on the SHA-256 unique key.

Run the tests:

```bash
npm test            # from the repository root, or functions/upload
```

The fixture tests assert the clean-count invariant, the 96/day grid, dedupe
behaviour, timestamp/unit normalisation, invalid status handling and upload
validation.

---

## Deploy

Everything runs on free tiers. The deploy is three independent pieces.

### 1. Neon

1. Create a Neon project and copy the connection string.
2. Apply the schema:
   ```bash
   cd functions/upload
   DATABASE_URL="postgresql://..." npm run db:migrate
   ```

### 2. AWS Lambda

```bash
cd functions/upload
npm install

DATABASE_URL="postgresql://..." \
ALLOWED_ORIGINS="https://sla.manv.blog,https://monitoring-assignment.vercel.app,http://localhost:3000" \
AWS_REGION="ap-south-1" \
npm run deploy
```

`scripts/deploy.mjs` (AWS CLI, no SAM/Docker required) builds a single-file
bundle, creates the IAM role if needed, creates or updates the function, enables
a public Function URL, and prints the URL. The function uses `nodejs22.x`,
512 MB, a 60-second timeout, and stores `DATABASE_URL` / `ALLOWED_ORIGINS` in
environment variables.

### 3. Vercel

Set the project root to `web/`, then add environment variables:

- `DATABASE_URL` — the Neon connection string
- `NEXT_PUBLIC_UPLOAD_URL` — the Lambda Function URL from step 2

Deploy with the dashboard or:

```bash
cd web
vercel --prod
```

After the first Vercel deploy, update `ALLOWED_ORIGINS` on the Lambda function to
the final production origin (for this deployment:
`https://sla.manv.blog` plus the default Vercel URL). Re-run the deploy command or
`aws lambda update-function-configuration`.

### Redeploy on demand

```bash
npm run db:migrate     # idempotent schema
npm run deploy:fn      # rebuild + update Lambda
npm run deploy:web     # Vercel production deploy
```

The schema is safe to re-run (`create table if not exists` / `create index if
not exists`).

---

## Verification

- **Unit tests:** 33 tests over the five real fixtures; each asserts the exact
  raw/clean/duplicate counts, 96 checks per service-day, the 15-minute grid,
  normalised latency bounds and all quality counters.
- **Local E2E (verified 2026-12-09 against Neon):** all five fixtures written
  through the real handler code path — 4,320 / 5,760 / 6,720 / 10,080 / 14,400
  stored rows, each with 100% grid coverage; re-uploading a fixture returned
  `reused: true` and inserted nothing.
- **Live function checks (2026-12-10):** `GET /` → health JSON; `OPTIONS` with
  `Origin: http://localhost:3000` → 204 + CORS headers; `POST` the 9-day fixture
  → `200` with `reused: true`; `POST` a fresh CSV → `201`, 2 rows stored, `0.15 s`
  converted to `150 ms`, then the smoke dataset was deleted.
- **Dashboard checks:** single-day filter on the 9-day file returned 480
  readings; a two-day range returned 960; service + day returned 96 with
  91.667% availability; the invalid filter returned the single `999` row with
  its flag.
- **Live E2E:** a CSV uploaded from the browser on https://sla.manv.blog went
  through the deployed Lambda into Neon and opened the new dataset dashboard;
  re-uploading the 9-day fixture returned `reused: true`. All five fixtures were
  also exercised through the same handler path locally with exact row counts.
- **Incident cross-check:** detected incident clusters match the signal in
  `docs/dataset_incident_log.json`.
- **Rate limit:** 11 rapid `POST`s from one IP → the 11th returns `429` with
  `Retry-After`; the bucket is reset after the window (or by deleting the test
  rows).
- **Negative checks:** missing headers, empty file, oversized file, duplicate
  upload (idempotent), and conflicting service names.

---

## What I would do differently with more time

- **Streaming / background ingestion** for much larger files (S3 → Lambda →
  job table) instead of a single 5 MB synchronous request.
- **A real incidents table** written at ingest time, with acknowledgement and
  alerting, instead of clustering on read.
- **Time-weighted SLA** and explicit counting of missing checks (expected
  denominator) rather than only present checks.
- **Cross-agent agreement checks** — if two agents disagree on a status for the
  same check point, flag it for review instead of picking one.
- **Authentication** on the public upload endpoint (out of scope for this
  exercise), with server-side ownership so uploads are private across devices
  rather than only hidden from the landing-page list. Rate limiting is already
  in place; a production deployment would move it to a WAF/edge layer as well.
- **Playwright E2E tests** and visual regression coverage.
- **Typed schema/migrations** (Drizzle) and partitioned `checks` for
  multi-year retention.
- **Compression** (gzip the CSV on the wire) and a resumable upload UI.

---

## Repository layout

```
.
├─ web/                       Next.js 15 app (Vercel)
│  ├─ app/                    upload page, dashboard page
│  ├─ components/             upload form, stats and logs components
│  └─ lib/                    Neon client, SQL queries, filters, formatting
├─ functions/upload/          standalone AWS Lambda
│  ├─ src/clean.ts            pure parse → normalise → validate → dedupe
│  ├─ src/handler.ts          Function URL entry (payload 2.0)
│  ├─ src/store.ts            transactional persistence
│  ├─ tests/                  Vitest fixtures (the five real CSVs)
│  └─ scripts/                migrate, local invoke, AWS CLI deploy
├─ db/schema.sql              Postgres schema
├─ docs/dataset_incident_log.json
└─ README.md
```

Commit history is incremental: scaffold, cleaning pipeline, fixture tests,
schema, handler, deploy tooling, web scaffold, upload screen, stats, logs, docs,
verification.
