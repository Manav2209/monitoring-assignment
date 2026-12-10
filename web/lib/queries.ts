import { query } from "./db";
import { MAX_PAGE } from "./constants";
import type {
  CheckRecord,
  DailyCell,
  Dataset,
  FailureRow,
  OverallStats,
  ResultFilter,
  ServiceRef,
  ServiceStats,
  StatusCount,
} from "./types";

export interface Scope {
  datasetId: string;
  from: Date;
  to: Date;
  serviceId?: string | null;
}

interface DatasetRow extends Omit<Dataset, "services"> {
  services: string | ServiceRef[];
}

export interface LogPage {
  rows: CheckRecord[];
  total: number;
}

export interface DashboardData {
  overall: OverallStats;
  services: ServiceStats[];
  daily: DailyCell[];
  statuses: StatusCount[];
  failures: FailureRow[];
  agents: string[];
  logs: LogPage;
}

interface FailureJson {
  serviceId: string;
  serviceName: string;
  checkedAt: string;
  statusCode: number;
}

interface DashboardStatsJson {
  overall: {
    checks: number;
    failures: number;
    invalid: number;
    p50: number | null;
    p95: number | null;
    p99: number | null;
    firstCheck: string | null;
    lastCheck: string | null;
  };
  services: ServiceStats[];
  daily: DailyCell[];
  statuses: StatusCount[];
  failures: FailureJson[];
  agents: string[];
}

interface CheckRowJson {
  id: number | string;
  serviceId: string;
  serviceName: string;
  checkedAt: string;
  statusCode: number;
  latencyMs: number | null;
  agent: string | null;
  region: string | null;
  isFailure: boolean;
  isValid: boolean;
  flags: string[] | null;
}

const DATASET_COLUMNS = `
  id, filename, uploaded_at, range_start, range_end,
  raw_rows, clean_rows, duplicates_removed, rejected_rows, invalid_rows,
  missing_latency, negative_latency, normalized_timestamps, normalized_units,
  services
`;

/**
 * Dataset rows are immutable, and every upload gets a new UUID. Caching them
 * per server instance removes one Neon round trip from repeat dashboard views.
 */
const datasetCache = new Map<string, Dataset>();

/**
 * Dashboard responses are immutable for a given dataset + filter combination
 * (uploads only ever insert new dataset ids). A short in-process cache makes
 * toggling back and forth between the same window instant, which is exactly
 * what happens while reviewing a dashboard.
 */
const dashboardCache = new Map<
  string,
  { data: DashboardData; expires: number }
>();
const DASHBOARD_CACHE_TTL_MS = 5 * 60 * 1000;
const DASHBOARD_CACHE_LIMIT = 100;

export async function getDataset(id: string): Promise<Dataset | null> {
  const cached = datasetCache.get(id);
  if (cached !== undefined) return cached;

  const rows = await query<DatasetRow>(
    `select ${DATASET_COLUMNS} from datasets where id = $1`,
    [id],
  );
  const row = rows[0];
  if (row === undefined) return null;

  const dataset = parseDataset(row);
  datasetCache.set(id, dataset);
  return dataset;
}

/**
 * One query for the whole dashboard: overall stats, per-service stats, daily
 * grid, status counts, failure rows and the current log page. The database is
 * often far from the server, so collapsing eight round trips into one is the
 * single biggest performance win.
 */
export async function getDashboardData(
  scope: Scope,
  filters: { result: ResultFilter; agent?: string | null },
  pageNumber: number,
  pageSize: number,
): Promise<DashboardData> {
  const cacheKey = [
    scope.datasetId,
    scope.from.toISOString(),
    scope.to.toISOString(),
    scope.serviceId ?? "",
    filters.result,
    filters.agent ?? "",
    pageNumber,
    pageSize,
  ].join("|");

  const cached = dashboardCache.get(cacheKey);
  if (cached !== undefined && cached.expires > Date.now()) {
    return cached.data;
  }

  const params: unknown[] = [
    scope.datasetId,
    scope.from.toISOString(),
    scope.to.toISOString(),
  ];

  let scopedWhere = "dataset_id = $1 and checked_at >= $2 and checked_at < $3";
  if (scope.serviceId) {
    params.push(scope.serviceId);
    scopedWhere += ` and service_id = $${params.length}`;
  }

  const logClauses: string[] = [];
  if (filters.agent) {
    params.push(filters.agent);
    logClauses.push(`agent = $${params.length}`);
  }
  if (filters.result === "success") {
    logClauses.push("is_valid and not is_failure");
  } else if (filters.result === "failure") {
    logClauses.push("is_valid and is_failure");
  } else if (filters.result === "invalid") {
    logClauses.push("not is_valid");
  }
  const logWhere =
    logClauses.length === 0 ? "" : `where ${logClauses.join(" and ")}`;

  const safePage = Math.min(Math.max(1, pageNumber), MAX_PAGE);
  params.push(pageSize);
  const limitIndex = params.length;
  params.push((safePage - 1) * pageSize);
  const offsetIndex = params.length;

  const rows = await query<{
    stats: DashboardStatsJson | string;
    total: number;
    rows: CheckRowJson[] | string;
  }>(
    `
    with scoped as (
      select *
      from checks
      where ${scopedWhere}
    ),
    log_scoped as (
      select * from scoped
      ${logWhere}
    ),
    stats as (
      select json_build_object(
        'overall', (
          select json_build_object(
            'checks', (count(*) filter (where is_valid))::int,
            'failures', (count(*) filter (where is_valid and is_failure))::int,
            'invalid', (count(*) filter (where not is_valid))::int,
            'p50', (percentile_cont(0.5) within group (order by latency_ms)
              filter (where is_valid and latency_ms is not null))::float8,
            'p95', (percentile_cont(0.95) within group (order by latency_ms)
              filter (where is_valid and latency_ms is not null))::float8,
            'p99', (percentile_cont(0.99) within group (order by latency_ms)
              filter (where is_valid and latency_ms is not null))::float8,
            'firstCheck', to_char(
              min(checked_at) at time zone 'UTC',
              'YYYY-MM-DD"T"HH24:MI:SS"Z"'
            ),
            'lastCheck', to_char(
              max(checked_at) at time zone 'UTC',
              'YYYY-MM-DD"T"HH24:MI:SS"Z"'
            )
          )
          from scoped
        ),
        'services', (
          select coalesce(json_agg(s order by s."serviceId"), '[]'::json)
          from (
            select
              service_id as "serviceId",
              service_name as "serviceName",
              (count(*) filter (where is_valid))::int as checks,
              (count(*) filter (where is_valid and is_failure))::int as failures,
              (count(*) filter (where not is_valid))::int as invalid,
              (percentile_cont(0.5) within group (order by latency_ms)
                filter (where is_valid and latency_ms is not null))::float8 as p50,
              (percentile_cont(0.95) within group (order by latency_ms)
                filter (where is_valid and latency_ms is not null))::float8 as p95,
              (percentile_cont(0.99) within group (order by latency_ms)
                filter (where is_valid and latency_ms is not null))::float8 as p99
            from scoped
            group by service_id, service_name
          ) s
        ),
        'daily', (
          select coalesce(json_agg(d order by d."serviceId", d.day), '[]'::json)
          from (
            select
              service_id as "serviceId",
              to_char((checked_at at time zone 'UTC')::date, 'YYYY-MM-DD') as day,
              (count(*) filter (where is_valid))::int as checks,
              (count(*) filter (where is_valid and is_failure))::int as failures
            from scoped
            group by service_id, day
          ) d
        ),
        'statuses', (
          select coalesce(json_agg(st order by st."statusCode"), '[]'::json)
          from (
            select status_code as "statusCode", (count(*))::int as count
            from scoped
            group by status_code
          ) st
        ),
        'failures', (
          select coalesce(
            json_agg(f order by f."serviceId", f."checkedAt"),
            '[]'::json
          )
          from (
            select
              service_id as "serviceId",
              service_name as "serviceName",
              to_char(
                checked_at at time zone 'UTC',
                'YYYY-MM-DD"T"HH24:MI:SS"Z"'
              ) as "checkedAt",
              status_code as "statusCode"
            from scoped
            where is_valid and is_failure
          ) f
        ),
        'agents', (
          select coalesce(json_agg(a order by a), '[]'::json)
          from (
            select distinct agent as a
            from scoped
            where agent is not null
          ) x
        )
      ) as payload
    )
    select
      (select payload from stats) as stats,
      (select (count(*))::int from log_scoped) as total,
      coalesce(
        (
          select json_agg(p order by p."checkedAt" desc, p."serviceId" asc)
          from (
            select
              id,
              service_id as "serviceId",
              service_name as "serviceName",
              to_char(
                checked_at at time zone 'UTC',
                'YYYY-MM-DD"T"HH24:MI:SS"Z"'
              ) as "checkedAt",
              status_code as "statusCode",
              latency_ms as "latencyMs",
              agent,
              region,
              is_failure as "isFailure",
              is_valid as "isValid",
              flags
            from log_scoped
            order by checked_at desc, service_id asc
            limit $${limitIndex} offset $${offsetIndex}
          ) p
        ),
        '[]'::json
      ) as rows
    `,
    params,
  );

  const payload = rows[0];
  if (payload === undefined) {
    throw new Error("Dashboard query returned no rows");
  }

  const stats = asObject<DashboardStatsJson>(payload.stats);
  const logRows = asObject<CheckRowJson[]>(payload.rows);

  const data: DashboardData = {
    overall: {
      checks: Number(stats.overall?.checks ?? 0),
      failures: Number(stats.overall?.failures ?? 0),
      invalid: Number(stats.overall?.invalid ?? 0),
      p50: nullableNumber(stats.overall?.p50),
      p95: nullableNumber(stats.overall?.p95),
      p99: nullableNumber(stats.overall?.p99),
      firstCheck: stats.overall?.firstCheck ?? null,
      lastCheck: stats.overall?.lastCheck ?? null,
    },
    services: (stats.services ?? []).map((service) => ({
      serviceId: service.serviceId,
      serviceName: service.serviceName,
      checks: Number(service.checks),
      failures: Number(service.failures),
      invalid: Number(service.invalid),
      p50: nullableNumber(service.p50),
      p95: nullableNumber(service.p95),
      p99: nullableNumber(service.p99),
    })),
    daily: (stats.daily ?? []).map((cell) => ({
      serviceId: cell.serviceId,
      day: cell.day,
      checks: Number(cell.checks),
      failures: Number(cell.failures),
    })),
    statuses: (stats.statuses ?? []).map((status) => ({
      statusCode: Number(status.statusCode),
      count: Number(status.count),
    })),
    failures: (stats.failures ?? []).map((failure) => ({
      service_id: failure.serviceId,
      service_name: failure.serviceName,
      checked_at: failure.checkedAt,
      status_code: Number(failure.statusCode),
    })),
    agents: stats.agents ?? [],
    logs: {
      total: Number(payload.total ?? 0),
      rows: logRows.map(mapCheckRow),
    },
  };

  if (dashboardCache.size >= DASHBOARD_CACHE_LIMIT) {
    const oldest = dashboardCache.keys().next().value;
    if (oldest !== undefined) dashboardCache.delete(oldest);
  }
  dashboardCache.set(cacheKey, {
    data,
    expires: Date.now() + DASHBOARD_CACHE_TTL_MS,
  });

  return data;
}

export async function getChecksPage(
  scope: Scope,
  filters: { result: ResultFilter; agent?: string | null },
  pageNumber: number,
  pageSize: number,
): Promise<LogPage> {
  const params: unknown[] = [
    scope.datasetId,
    scope.from.toISOString(),
    scope.to.toISOString(),
  ];

  let where = "dataset_id = $1 and checked_at >= $2 and checked_at < $3";
  if (scope.serviceId) {
    params.push(scope.serviceId);
    where += ` and service_id = $${params.length}`;
  }
  if (filters.agent) {
    params.push(filters.agent);
    where += ` and agent = $${params.length}`;
  }
  if (filters.result === "success") {
    where += " and is_valid and not is_failure";
  } else if (filters.result === "failure") {
    where += " and is_valid and is_failure";
  } else if (filters.result === "invalid") {
    where += " and not is_valid";
  }

  const safePage = Math.min(Math.max(1, pageNumber), MAX_PAGE);
  params.push(pageSize);
  const limitIndex = params.length;
  params.push((safePage - 1) * pageSize);
  const offsetIndex = params.length;

  const rows = await query<{
    total: number;
    rows: CheckRowJson[] | string;
  }>(
    `
    with filtered as (
      select * from checks where ${where}
    )
    select
      (select (count(*))::int from filtered) as total,
      coalesce(
        (
          select json_agg(p order by p."checkedAt" desc, p."serviceId" asc)
          from (
            select
              id,
              service_id as "serviceId",
              service_name as "serviceName",
              to_char(
                checked_at at time zone 'UTC',
                'YYYY-MM-DD"T"HH24:MI:SS"Z"'
              ) as "checkedAt",
              status_code as "statusCode",
              latency_ms as "latencyMs",
              agent,
              region,
              is_failure as "isFailure",
              is_valid as "isValid",
              flags
            from filtered
            order by checked_at desc, service_id asc
            limit $${limitIndex} offset $${offsetIndex}
          ) p
        ),
        '[]'::json
      ) as rows
    `,
    params,
  );

  const payload = rows[0];
  if (payload === undefined) {
    return { rows: [], total: 0 };
  }

  return {
    total: Number(payload.total ?? 0),
    rows: asObject<CheckRowJson[]>(payload.rows).map(mapCheckRow),
  };
}

function mapCheckRow(row: CheckRowJson): CheckRecord {
  return {
    id: Number(row.id),
    service_id: row.serviceId,
    service_name: row.serviceName,
    checked_at: row.checkedAt,
    status_code: Number(row.statusCode),
    latency_ms: nullableNumber(row.latencyMs),
    agent: row.agent,
    region: row.region,
    is_failure: Boolean(row.isFailure),
    is_valid: Boolean(row.isValid),
    flags: row.flags ?? [],
  };
}

function parseDataset(row: DatasetRow): Dataset {
  return {
    ...row,
    uploaded_at: toIso(row.uploaded_at) ?? "",
    range_start: toIso(row.range_start) ?? "",
    range_end: toIso(row.range_end) ?? "",
    raw_rows: Number(row.raw_rows),
    clean_rows: Number(row.clean_rows),
    duplicates_removed: Number(row.duplicates_removed),
    rejected_rows: Number(row.rejected_rows),
    invalid_rows: Number(row.invalid_rows),
    missing_latency: Number(row.missing_latency),
    negative_latency: Number(row.negative_latency),
    normalized_timestamps: Number(row.normalized_timestamps),
    normalized_units: Number(row.normalized_units),
    services:
      typeof row.services === "string"
        ? (JSON.parse(row.services) as ServiceRef[])
        : row.services,
  };
}

function toIso(value: string | Date | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  const normalized = value.includes("T") ? value : value.replace(" ", "T");
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString();
}

function asObject<T>(value: T | string): T {
  return typeof value === "string" ? (JSON.parse(value) as T) : value;
}

function nullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}
