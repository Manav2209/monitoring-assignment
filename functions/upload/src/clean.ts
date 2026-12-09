import { parse } from "csv-parse/sync";
import {
  type CleanCheck,
  type CleanResult,
  type CleanStats,
  CsvValidationError,
  type RawCheck,
  REQUIRED_COLUMNS,
  type ServiceRef,
} from "./types";

const EPOCH_SECONDS = /^\d{10}$/;
const EPOCH_MILLIS = /^\d{13}$/;
const OFFSET_SUFFIX = /[+-]\d{2}:\d{2}$/;
const HAS_ZONE = /(?:z|[+-]\d{2}:?\d{2})$/i;

/** Multipliers to normalise every supported unit to milliseconds. */
const UNIT_TO_MS: Record<string, number> = {
  ms: 1,
  millisecond: 1,
  milliseconds: 1,
  s: 1000,
  sec: 1000,
  second: 1000,
  seconds: 1000,
};

const MS_UNITS = new Set(["ms", "millisecond", "milliseconds"]);

export interface ParsedTimestamp {
  date: Date;
  kind: "iso" | "offset" | "epoch";
}

export interface NormalizedLatency {
  ms: number | null;
  flags: string[];
  unitNormalized: boolean;
  negative: boolean;
}

export interface NormalizedStatus {
  code: number;
  isValid: boolean;
  isFailure: boolean;
  flags: string[];
}

export class UploadTooLargeError extends Error {}

/**
 * Parse the CSV into raw string rows and validate the header.
 * Throws CsvValidationError for problems that make the whole file unusable.
 */
export function parseCsv(text: string): RawCheck[] {
  let records: string[][];
  try {
    records = parse(text, {
      bom: true,
      skip_empty_lines: true,
      relax_column_count: true,
      trim: true,
    }) as string[][];
  } catch (error) {
    throw new CsvValidationError(
      "CSV_PARSE_ERROR",
      `Could not parse CSV: ${(error as Error).message}`,
    );
  }

  if (records.length === 0) {
    throw new CsvValidationError("EMPTY_FILE", "The file is empty.");
  }

  const header = (records[0] ?? []).map((name) => name.trim().toLowerCase());
  const missing = REQUIRED_COLUMNS.filter((column) => !header.includes(column));
  if (missing.length > 0) {
    throw new CsvValidationError(
      "MISSING_COLUMNS",
      `Missing required column(s): ${missing.join(", ")}`,
    );
  }

  const index = new Map(header.map((name, position) => [name, position]));
  const get = (columns: string[], name: string): string => {
    const position = index.get(name);
    return (position === undefined ? "" : (columns[position] ?? "")).trim();
  };

  const rows: RawCheck[] = [];
  for (const columns of records.slice(1)) {
    const row: RawCheck = {
      service_id: get(columns, "service_id"),
      service_name: get(columns, "service_name"),
      timestamp: get(columns, "timestamp"),
      status_code: get(columns, "status_code"),
      latency: get(columns, "latency"),
      latency_unit: get(columns, "latency_unit"),
      agent: get(columns, "agent"),
      region: get(columns, "region"),
    };
    if (Object.values(row).every((value) => value === "")) continue;
    rows.push(row);
  }

  if (rows.length === 0) {
    throw new CsvValidationError(
      "NO_DATA_ROWS",
      "The file contains a header but no data rows.",
    );
  }

  return rows;
}

/** Normalise ISO-8601 (with Z or an offset) and epoch timestamps to UTC. */
export function parseTimestamp(raw: string): ParsedTimestamp | null {
  const value = raw.trim();
  if (value === "") return null;

  if (EPOCH_SECONDS.test(value)) {
    const date = new Date(Number(value) * 1000);
    return Number.isNaN(date.getTime()) ? null : { date, kind: "epoch" };
  }

  if (EPOCH_MILLIS.test(value)) {
    const date = new Date(Number(value));
    return Number.isNaN(date.getTime()) ? null : { date, kind: "epoch" };
  }

  // Treat a missing zone as UTC rather than the machine's local zone.
  const candidate = HAS_ZONE.test(value) ? value : `${value}Z`;
  const date = new Date(candidate);
  if (Number.isNaN(date.getTime())) return null;

  return { date, kind: OFFSET_SUFFIX.test(value) ? "offset" : "iso" };
}

/** Convert latency to milliseconds, nulling blanks, negatives and bad units. */
export function normalizeLatency(
  rawValue: string,
  rawUnit: string,
): NormalizedLatency {
  const value = rawValue.trim();
  const unit = rawUnit.trim().toLowerCase();

  if (value === "") {
    return { ms: null, flags: ["missing_latency"], unitNormalized: false, negative: false };
  }

  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return { ms: null, flags: ["invalid_latency"], unitNormalized: false, negative: false };
  }

  const factor = UNIT_TO_MS[unit];
  if (factor === undefined) {
    return {
      ms: null,
      flags: ["invalid_latency_unit"],
      unitNormalized: false,
      negative: false,
    };
  }

  const unitNormalized = !MS_UNITS.has(unit);

  if (numeric < 0) {
    return {
      ms: null,
      flags: ["negative_latency"],
      unitNormalized,
      negative: true,
    };
  }

  return {
    ms: roundMillis(numeric * factor),
    flags: [],
    unitNormalized,
    negative: false,
  };
}

/** Validate an HTTP status. 2xx is success; 4xx/5xx are failures. */
export function normalizeStatus(rawValue: string): NormalizedStatus {
  const code = Number(rawValue.trim());

  if (!Number.isInteger(code) || code < 100 || code > 599) {
    return {
      code: Number.isFinite(code) ? code : 0,
      isValid: false,
      isFailure: false,
      flags: ["invalid_status"],
    };
  }

  return {
    code,
    isValid: true,
    isFailure: code < 200 || code >= 300,
    flags: [],
  };
}

/** Reject uploads where one service id claims two different names. */
export function validateServiceMap(rows: RawCheck[]): void {
  const seen = new Map<string, string>();

  for (const row of rows) {
    if (row.service_id === "" || row.service_name === "") continue;

    const existing = seen.get(row.service_id);
    if (existing !== undefined && existing !== row.service_name) {
      throw new CsvValidationError(
        "SERVICE_NAME_CONFLICT",
        `Service "${row.service_id}" is reported as both "${existing}" and "${row.service_name}".`,
      );
    }

    seen.set(row.service_id, row.service_name);
  }
}

/**
 * Full pipeline: parse → validate → normalise → reject unusable rows → dedupe.
 * Duplicates are resolved by: valid status, then latency present, then agent-1,
 * then first occurrence in the file.
 */
export function cleanCsv(text: string): CleanResult {
  const rawRows = parseCsv(text);
  validateServiceMap(rawRows);

  const candidates: Array<{ row: CleanCheck; index: number }> = [];
  let epochTimestamps = 0;
  let offsetTimestamps = 0;
  let secondUnitRows = 0;
  let rejectedRows = 0;

  rawRows.forEach((raw, index) => {
    const timestamp = parseTimestamp(raw.timestamp);
    if (
      raw.service_id === "" ||
      raw.service_name === "" ||
      timestamp === null
    ) {
      rejectedRows += 1;
      return;
    }

    if (timestamp.kind === "epoch") epochTimestamps += 1;
    if (timestamp.kind === "offset") offsetTimestamps += 1;

    const status = normalizeStatus(raw.status_code);
    const latency = normalizeLatency(raw.latency, raw.latency_unit);
    if (latency.unitNormalized) secondUnitRows += 1;

    candidates.push({
      index,
      row: {
        serviceId: raw.service_id,
        serviceName: raw.service_name,
        checkedAt: timestamp.date,
        statusCode: status.code,
        latencyMs: latency.ms,
        agent: raw.agent === "" ? null : raw.agent,
        region: raw.region === "" ? null : raw.region,
        isFailure: status.isFailure,
        isValid: status.isValid,
        flags: [...status.flags, ...latency.flags],
      },
    });
  });

  const byCheckPoint = new Map<string, { row: CleanCheck; index: number }>();
  for (const candidate of candidates) {
    const key = `${candidate.row.serviceId}\u0000${candidate.row.checkedAt.toISOString()}`;
    const existing = byCheckPoint.get(key);
    if (existing === undefined || isBetter(candidate, existing)) {
      byCheckPoint.set(key, candidate);
    }
  }

  const rows = [...byCheckPoint.values()]
    .map((candidate) => candidate.row)
    .sort(
      (a, b) =>
        a.checkedAt.getTime() - b.checkedAt.getTime() ||
        a.serviceId.localeCompare(b.serviceId),
    );

  const services = [...new Map(rows.map((row) => [row.serviceId, row.serviceName])).entries()]
    .map(([serviceId, serviceName]): ServiceRef => ({ serviceId, serviceName }))
    .sort((a, b) => a.serviceId.localeCompare(b.serviceId));

  const timestamps = rows.map((row) => row.checkedAt.getTime());

  const stats: CleanStats = {
    rawRows: rawRows.length,
    cleanRows: rows.length,
    duplicatesRemoved: candidates.length - rows.length,
    rejectedRows,
    invalidRows: rows.filter((row) => !row.isValid).length,
    missingLatency: rows.filter((row) => row.latencyMs === null).length,
    negativeLatency: rows.filter((row) => row.flags.includes("negative_latency")).length,
    epochTimestamps,
    offsetTimestamps,
    secondUnitRows,
    rangeStart: timestamps.length > 0 ? new Date(Math.min(...timestamps)) : null,
    rangeEnd: timestamps.length > 0 ? new Date(Math.max(...timestamps)) : null,
    services,
  };

  return { rows, stats };
}

function roundMillis(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function isBetter(
  candidate: { row: CleanCheck; index: number },
  incumbent: { row: CleanCheck; index: number },
): boolean {
  const candidateScore = score(candidate.row);
  const incumbentScore = score(incumbent.row);

  for (let position = 0; position < candidateScore.length; position += 1) {
    const left = candidateScore[position] ?? 0;
    const right = incumbentScore[position] ?? 0;
    if (left !== right) return left < right;
  }

  return candidate.index < incumbent.index;
}

function score(row: CleanCheck): [number, number, number] {
  return [
    row.isValid ? 0 : 1,
    row.latencyMs === null ? 1 : 0,
    row.agent === "agent-1" ? 0 : 1,
  ];
}
