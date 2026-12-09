import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import type { CleanResult } from "./types";

export interface DatasetRecord {
  id: string;
  filename: string;
  file_sha256: string;
  uploaded_at: string | Date;
  range_start: string | Date;
  range_end: string | Date;
  raw_rows: number;
  clean_rows: number;
  duplicates_removed: number;
  rejected_rows: number;
  invalid_rows: number;
  missing_latency: number;
  negative_latency: number;
  normalized_timestamps: number;
  normalized_units: number;
  services: unknown;
}

export interface ApiDataset {
  id: string;
  filename: string;
  uploadedAt: string;
  rangeStart: string;
  rangeEnd: string;
  rawRows: number;
  cleanRows: number;
  duplicatesRemoved: number;
  rejectedRows: number;
  invalidRows: number;
  missingLatency: number;
  negativeLatency: number;
  normalizedTimestamps: number;
  normalizedUnits: number;
  services: { serviceId: string; serviceName: string }[];
}

type NeonClient = ReturnType<typeof neon>;
type NeonQuery = ReturnType<NeonClient>;

const DATASET_COLUMNS = `
  id, filename, file_sha256, uploaded_at, range_start, range_end,
  raw_rows, clean_rows, duplicates_removed, rejected_rows, invalid_rows,
  missing_latency, negative_latency, normalized_timestamps, normalized_units,
  services
`;

let client: NeonClient | undefined;

function getSql(): NeonClient {
  if (client === undefined) {
    const url = process.env.DATABASE_URL;
    if (!url) {
      throw new Error("DATABASE_URL is not configured");
    }
    client = neon(url);
  }
  return client;
}

export async function findDatasetByHash(sha256: string): Promise<ApiDataset | null> {
  const rows = (await getSql()(
    `select ${DATASET_COLUMNS} from datasets where file_sha256 = $1`,
    [sha256],
  )) as unknown as DatasetRecord[];
  const row = rows[0];
  return row === undefined ? null : serializeDataset(row);
}

export async function insertDataset(
  filename: string,
  sha256: string,
  result: CleanResult,
): Promise<ApiDataset> {
  const sql = getSql();
  const id = randomUUID();
  const { stats } = result;

  const datasetQuery = sql`
    insert into datasets (
      id, filename, file_sha256, range_start, range_end,
      raw_rows, clean_rows, duplicates_removed, rejected_rows, invalid_rows,
      missing_latency, negative_latency, normalized_timestamps, normalized_units,
      services
    ) values (
      ${id}, ${filename}, ${sha256},
      ${stats.rangeStart?.toISOString() ?? null}, ${stats.rangeEnd?.toISOString() ?? null},
      ${stats.rawRows}, ${stats.cleanRows}, ${stats.duplicatesRemoved}, ${stats.rejectedRows},
      ${stats.invalidRows}, ${stats.missingLatency}, ${stats.negativeLatency},
      ${stats.epochTimestamps + stats.offsetTimestamps}, ${stats.secondUnitRows},
      ${JSON.stringify(stats.services)}::jsonb
    )
    returning
      id, filename, file_sha256, uploaded_at, range_start, range_end,
      raw_rows, clean_rows, duplicates_removed, rejected_rows, invalid_rows,
      missing_latency, negative_latency, normalized_timestamps, normalized_units,
      services
  `;

  const rows = result.rows.map((row) => ({
    service_id: row.serviceId,
    service_name: row.serviceName,
    checked_at: row.checkedAt.toISOString(),
    status_code: row.statusCode,
    latency_ms: row.latencyMs,
    agent: row.agent,
    region: row.region,
    is_failure: row.isFailure,
    is_valid: row.isValid,
    flags: row.flags,
  }));

  // Insert in chunks to stay well inside HTTP request and parameter limits.
  // Every chunk runs in the same non-interactive transaction as the dataset.
  const chunkSize = 4_000;
  const checkQueries: NeonQuery[] = [];
  for (let offset = 0; offset < rows.length; offset += chunkSize) {
    const chunk = rows.slice(offset, offset + chunkSize);
    checkQueries.push(sql`
      insert into checks (
        dataset_id, service_id, service_name, checked_at, status_code,
        latency_ms, agent, region, is_failure, is_valid, flags
      )
      select
        ${id}::uuid, x.service_id, x.service_name, x.checked_at, x.status_code,
        x.latency_ms, x.agent, x.region, x.is_failure, x.is_valid, x.flags
      from jsonb_to_recordset(${JSON.stringify(chunk)}::jsonb) as x(
        service_id text,
        service_name text,
        checked_at timestamptz,
        status_code integer,
        latency_ms double precision,
        agent text,
        region text,
        is_failure boolean,
        is_valid boolean,
        flags text[]
      )
    `);
  }

  const results = (await sql.transaction([
    datasetQuery,
    ...checkQueries,
  ])) as unknown as DatasetRecord[][];
  const inserted = results[0]?.[0];
  if (inserted === undefined) {
    throw new Error("Dataset insert returned no row");
  }
  return serializeDataset(inserted);
}

export function serializeDataset(row: DatasetRecord): ApiDataset {
  return {
    id: row.id,
    filename: row.filename,
    uploadedAt: toIso(row.uploaded_at),
    rangeStart: toIso(row.range_start),
    rangeEnd: toIso(row.range_end),
    rawRows: Number(row.raw_rows),
    cleanRows: Number(row.clean_rows),
    duplicatesRemoved: Number(row.duplicates_removed),
    rejectedRows: Number(row.rejected_rows),
    invalidRows: Number(row.invalid_rows),
    missingLatency: Number(row.missing_latency),
    negativeLatency: Number(row.negative_latency),
    normalizedTimestamps: Number(row.normalized_timestamps),
    normalizedUnits: Number(row.normalized_units),
    services:
      typeof row.services === "string"
        ? (JSON.parse(row.services) as ApiDataset["services"])
        : (row.services as ApiDataset["services"]),
  };
}

function toIso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}
