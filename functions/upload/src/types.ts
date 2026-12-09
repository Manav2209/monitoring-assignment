/**
 * Domain types shared by the upload function and (by copy) the web app.
 * Keep this file dependency-free.
 */

export const REQUIRED_COLUMNS = [
  "service_id",
  "service_name",
  "timestamp",
  "status_code",
  "latency",
  "latency_unit",
  "agent",
  "region",
] as const;

export type RequiredColumn = (typeof REQUIRED_COLUMNS)[number];

export interface RawCheck {
  service_id: string;
  service_name: string;
  timestamp: string;
  status_code: string;
  latency: string;
  latency_unit: string;
  agent: string;
  region: string;
}

export interface CleanCheck {
  serviceId: string;
  serviceName: string;
  checkedAt: Date;
  statusCode: number;
  latencyMs: number | null;
  agent: string | null;
  region: string | null;
  isFailure: boolean;
  isValid: boolean;
  flags: string[];
}

export interface ServiceRef {
  serviceId: string;
  serviceName: string;
}

export interface CleanStats {
  rawRows: number;
  cleanRows: number;
  duplicatesRemoved: number;
  rejectedRows: number;
  invalidRows: number;
  missingLatency: number;
  negativeLatency: number;
  epochTimestamps: number;
  offsetTimestamps: number;
  secondUnitRows: number;
  rangeStart: Date | null;
  rangeEnd: Date | null;
  services: ServiceRef[];
}

export interface CleanResult {
  rows: CleanCheck[];
  stats: CleanStats;
}

/** Thrown for problems that invalidate the whole upload. */
export class CsvValidationError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "CsvValidationError";
  }
}
