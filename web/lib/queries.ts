import { query } from "./db";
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

const DATASET_COLUMNS = `
  id, filename, uploaded_at, range_start, range_end,
  raw_rows, clean_rows, duplicates_removed, rejected_rows, invalid_rows,
  missing_latency, negative_latency, normalized_timestamps, normalized_units,
  services
`;

export async function getDatasets(): Promise<Dataset[]> {
  const rows = await query<DatasetRow>(
    `select ${DATASET_COLUMNS} from datasets order by uploaded_at desc`,
  );
  return rows.map(parseDataset);
}

export async function getDataset(id: string): Promise<Dataset | null> {
  const rows = await query<DatasetRow>(
    `select ${DATASET_COLUMNS} from datasets where id = $1`,
    [id],
  );
  const row = rows[0];
  return row === undefined ? null : parseDataset(row);
}

export async function getOverallStats(scope: Scope): Promise<OverallStats> {
  const { sql, params } = buildWhere(scope);
  const rows = await query<{
    checks: number;
    failures: number;
    invalid: number;
    p50: number | null;
    p95: number | null;
    p99: number | null;
    first_check: string | Date | null;
    last_check: string | Date | null;
  }>(
    `
    select
      (count(*) filter (where is_valid))::int as checks,
      (count(*) filter (where is_valid and is_failure))::int as failures,
      (count(*) filter (where not is_valid))::int as invalid,
      (percentile_cont(0.5) within group (order by latency_ms)
        filter (where is_valid and latency_ms is not null))::float8 as p50,
      (percentile_cont(0.95) within group (order by latency_ms)
        filter (where is_valid and latency_ms is not null))::float8 as p95,
      (percentile_cont(0.99) within group (order by latency_ms)
        filter (where is_valid and latency_ms is not null))::float8 as p99,
      min(checked_at) as first_check,
      max(checked_at) as last_check
    from checks
    where ${sql}
    `,
    params,
  );

  const row = rows[0];
  return {
    checks: Number(row?.checks ?? 0),
    failures: Number(row?.failures ?? 0),
    invalid: Number(row?.invalid ?? 0),
    p50: nullableNumber(row?.p50),
    p95: nullableNumber(row?.p95),
    p99: nullableNumber(row?.p99),
    firstCheck: toIso(row?.first_check),
    lastCheck: toIso(row?.last_check),
  };
}

export async function getServiceStats(scope: Scope): Promise<ServiceStats[]> {
  const { sql, params } = buildWhere(scope);
  const rows = await query<{
    service_id: string;
    service_name: string;
    checks: number;
    failures: number;
    invalid: number;
    p50: number | null;
    p95: number | null;
    p99: number | null;
  }>(
    `
    select
      service_id,
      service_name,
      (count(*) filter (where is_valid))::int as checks,
      (count(*) filter (where is_valid and is_failure))::int as failures,
      (count(*) filter (where not is_valid))::int as invalid,
      (percentile_cont(0.5) within group (order by latency_ms)
        filter (where is_valid and latency_ms is not null))::float8 as p50,
      (percentile_cont(0.95) within group (order by latency_ms)
        filter (where is_valid and latency_ms is not null))::float8 as p95,
      (percentile_cont(0.99) within group (order by latency_ms)
        filter (where is_valid and latency_ms is not null))::float8 as p99
    from checks
    where ${sql}
    group by service_id, service_name
    order by service_id
    `,
    params,
  );

  return rows.map((row) => ({
    serviceId: row.service_id,
    serviceName: row.service_name,
    checks: Number(row.checks),
    failures: Number(row.failures),
    invalid: Number(row.invalid),
    p50: nullableNumber(row.p50),
    p95: nullableNumber(row.p95),
    p99: nullableNumber(row.p99),
  }));
}

export async function getDailyAvailability(scope: Scope): Promise<DailyCell[]> {
  const { sql, params } = buildWhere(scope);
  const rows = await query<{
    service_id: string;
    day: string;
    checks: number;
    failures: number;
  }>(
    `
    select
      service_id,
      (checked_at at time zone 'UTC')::date::text as day,
      (count(*) filter (where is_valid))::int as checks,
      (count(*) filter (where is_valid and is_failure))::int as failures
    from checks
    where ${sql}
    group by service_id, day
    order by service_id, day
    `,
    params,
  );

  return rows.map((row) => ({
    serviceId: row.service_id,
    day: row.day,
    checks: Number(row.checks),
    failures: Number(row.failures),
  }));
}

export async function getStatusBreakdown(scope: Scope): Promise<StatusCount[]> {
  const { sql, params } = buildWhere(scope);
  const rows = await query<{ status_code: number; count: number }>(
    `
    select status_code, (count(*))::int as count
    from checks
    where ${sql}
    group by status_code
    order by status_code
    `,
    params,
  );

  return rows.map((row) => ({
    statusCode: Number(row.status_code),
    count: Number(row.count),
  }));
}

export async function getFailureRows(scope: Scope): Promise<FailureRow[]> {
  const { sql, params } = buildWhere(scope);
  const rows = await query<{
    service_id: string;
    service_name: string;
    checked_at: string | Date;
    status_code: number;
  }>(
    `
    select service_id, service_name, checked_at, status_code
    from checks
    where ${sql} and is_valid and is_failure
    order by service_id, checked_at
    `,
    params,
  );

  return rows.map((row) => ({
    service_id: row.service_id,
    service_name: row.service_name,
    checked_at: toIso(row.checked_at) ?? "",
    status_code: Number(row.status_code),
  }));
}

export async function getAgentOptions(datasetId: string): Promise<string[]> {
  const rows = await query<{ agent: string }>(
    `
    select distinct agent
    from checks
    where dataset_id = $1 and agent is not null
    order by agent
    `,
    [datasetId],
  );
  return rows.map((row) => row.agent);
}

export interface LogPage {
  rows: CheckRecord[];
  total: number;
}

export async function getChecks(
  scope: Scope,
  filters: { result: ResultFilter; agent?: string | null },
  page: number,
  pageSize: number,
): Promise<LogPage> {
  const { sql, params } = buildWhere(scope, filters);
  const safePage = Math.max(1, page);
  const limit = pageSize;
  const offset = (safePage - 1) * pageSize;

  const countRows = await query<{ total: number }>(
    `select (count(*))::int as total from checks where ${sql}`,
    params,
  );

  const rows = await query<{
    id: string | number;
    service_id: string;
    service_name: string;
    checked_at: string | Date;
    status_code: number;
    latency_ms: number | null;
    agent: string | null;
    region: string | null;
    is_failure: boolean;
    is_valid: boolean;
    flags: string[] | null;
  }>(
    `
    select
      id, service_id, service_name, checked_at, status_code, latency_ms,
      agent, region, is_failure, is_valid, flags
    from checks
    where ${sql}
    order by checked_at desc, service_id asc
    limit $${params.length + 1} offset $${params.length + 2}
    `,
    [...params, limit, offset],
  );

  return {
    total: Number(countRows[0]?.total ?? 0),
    rows: rows.map((row) => ({
      id: Number(row.id),
      service_id: row.service_id,
      service_name: row.service_name,
      checked_at: toIso(row.checked_at) ?? "",
      status_code: Number(row.status_code),
      latency_ms: nullableNumber(row.latency_ms),
      agent: row.agent,
      region: row.region,
      is_failure: Boolean(row.is_failure),
      is_valid: Boolean(row.is_valid),
      flags: row.flags ?? [],
    })),
  };
}

function buildWhere(
  scope: Scope,
  filters?: { result?: ResultFilter; agent?: string | null },
): { sql: string; params: unknown[] } {
  const params: unknown[] = [];
  const clauses: string[] = [];

  params.push(scope.datasetId);
  clauses.push(`dataset_id = $${params.length}`);

  params.push(scope.from.toISOString());
  clauses.push(`checked_at >= $${params.length}`);

  params.push(scope.to.toISOString());
  clauses.push(`checked_at < $${params.length}`);

  if (scope.serviceId) {
    params.push(scope.serviceId);
    clauses.push(`service_id = $${params.length}`);
  }

  if (filters?.agent) {
    params.push(filters.agent);
    clauses.push(`agent = $${params.length}`);
  }

  if (filters?.result === "success") {
    clauses.push("is_valid and not is_failure");
  } else if (filters?.result === "failure") {
    clauses.push("is_valid and is_failure");
  } else if (filters?.result === "invalid") {
    clauses.push("not is_valid");
  }

  return { sql: clauses.join(" and "), params };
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

function nullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}
